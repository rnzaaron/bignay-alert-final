import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  ActivityLog,
  Announcement,
  AppNotification,
  DashboardStats,
  EvacuationCenter,
  Hotline,
  Incident,
  IncidentMessage,
  RegistrationApplication,
  ResponderProfile,
  SafetyCheckIn,
  StaffAccount,
  UserProfile,
  Zone,
} from './models';

type IncidentHistoryFilters = {
  status?: string;
  incident_type?: string;
  priority?: string;
  zone_id?: string;
  search?: string;
  page?: number;
  page_size?: number;
};

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private ws: WebSocket | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private activeIncidentHistoryFilters: IncidentHistoryFilters | undefined;

  readonly profile = signal<UserProfile | null>(null);
  readonly zones = signal<Zone[]>([]);
  readonly incidents = signal<Incident[]>([]);
  readonly incidentHistory = signal<Incident[]>([]);
  readonly incidentHistoryTotal = signal(0);
  readonly responders = signal<ResponderProfile[]>([]);
  readonly announcements = signal<Announcement[]>([]);
  readonly activeAnnouncements = signal<Announcement[]>([]);
  readonly notifications = signal<AppNotification[]>([]);
  readonly unreadCount = signal<number>(0);
  readonly hotlines = signal<Hotline[]>([]);
  readonly evacuationCenters = signal<EvacuationCenter[]>([]);
  readonly activityLogs = signal<ActivityLog[]>([]);
  readonly residents = signal<UserProfile[]>([]);
  readonly staffAccounts = signal<StaffAccount[]>([]);
  readonly registrationApplications = signal<RegistrationApplication[]>([]);
  readonly checkIns = signal<SafetyCheckIn[]>([]);
  readonly stats = signal<DashboardStats | null>(null);
  readonly myResponder = signal<ResponderProfile | null>(null);
  readonly wsConnected = signal<boolean>(false);
  readonly offlineQueueCount = signal<number>(0);

  async bootstrap(): Promise<void> {
    await firstValueFrom(this.http.get('/api/csrf/', { withCredentials: true })).catch(() => undefined);
    window.addEventListener('online', () => void this.syncOfflineIncidentQueue());
    void this.refreshOfflineQueueCount();
    void this.syncOfflineIncidentQueue();
    await Promise.all([
      this.fetchZones(),
      this.fetchHotlines(),
      this.fetchEvacuationCenters(),
      this.fetchActiveAnnouncements(),
    ]);
    await this.restoreSession();
  }

  async restoreSession(): Promise<boolean> {
    try {
      const prof = await firstValueFrom(
        this.http.get<UserProfile>('/api/users/profile/', { withCredentials: true }),
      );
      this.profile.set(prof);
      await this.loadRoleWorkspace(prof);
      this.startRealtime();
      void this.syncOfflineIncidentQueue();
      return true;
    } catch {
      this.profile.set(null);
      return false;
    }
  }

  async loadRoleWorkspace(prof: UserProfile): Promise<void> {
    const tasks: Promise<unknown>[] = [
      this.fetchIncidents(),
      this.fetchNotifications(),
      this.fetchActiveAnnouncements(),
      this.fetchResponders(),
      this.fetchCheckIns(),
    ];
    if (prof.role === 'RESPONDER') {
      tasks.push(this.fetchMyResponder());
    }
    if (prof.role === 'ADMINISTRATOR') {
      tasks.push(
        this.fetchDashboardStats(),
        this.fetchAllAnnouncements(),
        this.fetchResidents(),
        this.fetchPendingRegistrations(),
        this.fetchStaffAccounts(),
        this.fetchIncidentHistory({ page: 1, page_size: 25 }),
        this.fetchActivityLogs(),
      );
    }
    await Promise.allSettled(tasks);
  }

  startRealtime(): void {
    this.stopRealtime();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    try {
      const socket = new WebSocket(wsUrl);
      this.ws = socket;
      socket.onopen = () => this.wsConnected.set(true);
      socket.onclose = () => this.wsConnected.set(false);
      socket.onerror = () => this.wsConnected.set(false);
      socket.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          this.handleRealtimeEvent(msg.type, msg.payload);
        } catch {
          // ignore malformed frame
        }
      };
    } catch {
      this.wsConnected.set(false);
    }

    // Periodic notification & workspace sync polling (15s)
    this.pollTimer = setInterval(() => {
      if (this.profile()) {
        void this.fetchNotifications();
        void this.fetchIncidents();
        void this.fetchResponders();
        if (this.profile()?.role === 'ADMINISTRATOR') {
          void this.fetchDashboardStats();
          void this.fetchIncidentHistory();
        }
      }
    }, 15000);
  }

  stopRealtime(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.wsConnected.set(false);
  }

  private handleRealtimeEvent(type: string, payload: unknown): void {
    const prof = this.profile();
    if (!prof) return;

    if (type === 'notification:new') {
      const note = payload as AppNotification;
      if (note.recipient_id === prof.user_id) {
        const exists = this.notifications().some((n) => n.id === note.id);
        if (!exists) {
          this.notifications.update((list) => [note, ...list]);
          this.unreadCount.update((c) => c + (note.is_read ? 0 : 1));
          if (
            prof.notification_permission &&
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted'
          ) {
            new Notification(note.title, { body: note.message, tag: note.id });
          }
        }
        if (prof.role === 'ADMINISTRATOR' && note.type === 'ID_VERIFICATION') {
          void this.fetchPendingRegistrations();
        }
      }
    } else if (type === 'incident:created' || type === 'incident:updated') {
      void this.fetchIncidents();
      if (prof.role === 'ADMINISTRATOR') {
        void this.fetchDashboardStats();
        void this.fetchIncidentHistory();
      }
    } else if (type === 'responder:location' || type === 'responder:updated') {
      const resp = payload as ResponderProfile;
      this.responders.update((list) => {
        const idx = list.findIndex((r) => r.id === resp.id);
        if (idx === -1) return [...list, resp];
        const copy = [...list];
        copy[idx] = { ...copy[idx], ...resp };
        return copy;
      });
      if (this.myResponder()?.id === resp.id) {
        this.myResponder.set(resp);
      }
    } else if (type === 'announcement:new') {
      void this.fetchActiveAnnouncements();
      if (prof.role === 'ADMINISTRATOR') {
        void this.fetchAllAnnouncements();
      }
    } else if (type === 'activity:new' && prof.role === 'ADMINISTRATOR') {
      const entry = payload as ActivityLog;
      if (!this.activityLogs().some((l) => l.id === entry.id)) {
        this.activityLogs.update((list) => [entry, ...list]);
      }
    } else if (type === 'checkin:new') {
      void this.fetchCheckIns();
    }
  }

  // Auth
  async login(username: string, password: string): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/users/login/', { username, password }, { withCredentials: true }),
    );
    await this.restoreSession();
  }

  async register(body: {
    username: string;
    email: string;
    password: string;
    contact_number: string;
    address: string;
    zone_id: string;
    emergency_contact_name: string;
    emergency_contact_number: string;
    privacy_consent: boolean;
    id_front_data: string;
    id_back_data: string;
  }): Promise<{ id: string; status: 'PENDING'; message: string }> {
    return firstValueFrom(
      this.http.post<{ id: string; status: 'PENDING'; message: string }>(
        '/api/users/register/',
        body,
        { withCredentials: true },
      ),
    );
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.http.post('/api/users/logout/', {}, { withCredentials: true }));
    } finally {
      this.stopRealtime();
      this.profile.set(null);
      this.incidents.set([]);
      this.incidentHistory.set([]);
      this.incidentHistoryTotal.set(0);
      this.activeIncidentHistoryFilters = undefined;
      this.notifications.set([]);
      this.unreadCount.set(0);
      this.myResponder.set(null);
      this.activityLogs.set([]);
      this.residents.set([]);
      this.registrationApplications.set([]);
      this.stats.set(null);
    }
  }

  async updateProfile(patch: Partial<UserProfile>): Promise<UserProfile> {
    const updated = await firstValueFrom(
      this.http.patch<UserProfile>('/api/users/profile/', patch, { withCredentials: true }),
    );
    this.profile.set(updated);
    return updated;
  }

  async uploadResidentId(id_front_data: string, id_back_data: string): Promise<UserProfile> {
    const updated = await firstValueFrom(
      this.http.post<UserProfile>(
        '/api/users/profile/id-upload/',
        { id_front_data, id_back_data },
        { withCredentials: true },
      ),
    );
    this.profile.set(updated);
    return updated;
  }

  async submitSafetyCheckIn(body: {
    status: 'SAFE' | 'NEEDS_ASSISTANCE';
    note: string;
    latitude: number | null;
    longitude: number | null;
  }): Promise<SafetyCheckIn> {
    const created = await firstValueFrom(
      this.http.post<SafetyCheckIn>('/api/users/check-in/', body, { withCredentials: true }),
    );
    await this.restoreSession();
    return created;
  }

  // Zones
  async fetchZones(): Promise<void> {
    const list = await firstValueFrom(this.http.get<Zone[]>('/api/zones/'));
    this.zones.set(list);
  }

  async createZone(body: Partial<Zone>): Promise<Zone> {
    const created = await firstValueFrom(
      this.http.post<Zone>('/api/zones/', body, { withCredentials: true }),
    );
    await this.fetchZones();
    return created;
  }

  // Incidents
  async fetchIncidents(filters?: {
    status?: string;
    incident_type?: string;
    priority?: string;
    zone_id?: string;
    search?: string;
  }): Promise<Incident[]> {
    let params = new HttpParams();
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.incident_type) params = params.set('incident_type', filters.incident_type);
    if (filters?.priority) params = params.set('priority', filters.priority);
    if (filters?.zone_id) params = params.set('zone_id', filters.zone_id);
    if (filters?.search) params = params.set('search', filters.search);

    const list = await firstValueFrom(
      this.http.get<Incident[]>('/api/incidents/', { params, withCredentials: true }),
    );
    this.incidents.set(list);
    return list;
  }

  async fetchIncidentHistory(filters?: IncidentHistoryFilters): Promise<Incident[]> {
    if (filters) this.activeIncidentHistoryFilters = filters;
    const activeFilters = this.activeIncidentHistoryFilters ?? { page: 1, page_size: 25 };
    let params = new HttpParams();
    if (activeFilters.status) params = params.set('status', activeFilters.status);
    if (activeFilters.incident_type) params = params.set('incident_type', activeFilters.incident_type);
    if (activeFilters.priority) params = params.set('priority', activeFilters.priority);
    if (activeFilters.zone_id) params = params.set('zone_id', activeFilters.zone_id);
    if (activeFilters.search) params = params.set('search', activeFilters.search);
    params = params.set('page', activeFilters.page ?? 1);
    params = params.set('page_size', activeFilters.page_size ?? 25);

    const result = await firstValueFrom(
      this.http.get<{ items: Incident[]; total: number; page: number; page_size: number }>(
        '/api/incidents/',
        { params, withCredentials: true },
      ),
    );
    this.incidentHistory.set(result.items);
    this.incidentHistoryTotal.set(result.total);
    return result.items;
  }
  async createIncident(body: {
    incident_type: string;
    priority?: string;
    description: string;
    location: string;
    zone_id: string;
    latitude: number | null;
    longitude: number | null;
    photo_data?: string;
    is_sos?: boolean;
  }): Promise<Incident> {
    try {
      const created = await firstValueFrom(
        this.http.post<Incident>('/api/incidents/', body, { withCredentials: true }),
      );
      await this.fetchIncidents();
      if (this.profile()?.role === 'ADMINISTRATOR') {
        await this.fetchDashboardStats();
      }
      return created;
    } catch (error) {
      if (!navigator.onLine) {
        await this.queueOfflineIncident(body);
        throw new Error('OFFLINE_QUEUED');
      }
      throw error;
    }
  }

  async updateIncidentStatus(
    id: string,
    body: {
      status: string;
      rejection_reason?: string;
      cancellation_reason?: string;
      priority?: string;
      note?: string;
    },
  ): Promise<Incident> {
    const updated = await firstValueFrom(
      this.http.patch<Incident>(`/api/incidents/${id}/status/`, body, { withCredentials: true }),
    );
    await this.fetchIncidents();
    if (this.profile()?.role === 'ADMINISTRATOR') {
      await this.fetchDashboardStats();
      await this.fetchActivityLogs();
    }
    return updated;
  }

  async reviewDuplicateIncident(
    id: string,
    duplicateStatus: 'CONFIRMED_DUPLICATE' | 'NOT_DUPLICATE',
    note = '',
  ): Promise<Incident> {
    const updated = await firstValueFrom(
      this.http.patch<Incident>(
        `/api/incidents/${id}/duplicate-review/`,
        { duplicate_status: duplicateStatus, note },
        { withCredentials: true },
      ),
    );
    await this.fetchIncidents();
    await this.fetchIncidentHistory();
    return updated;
  }

  async assignResponder(incidentId: string, responderId: string): Promise<Incident> {
    const updated = await firstValueFrom(
      this.http.post<Incident>(
        `/api/incidents/${incidentId}/assign/`,
        { responder_id: responderId },
        { withCredentials: true },
      ),
    );
    await Promise.all([this.fetchIncidents(), this.fetchResponders(), this.fetchDashboardStats()]);
    return updated;
  }

  async fetchIncidentMessages(incidentId: string): Promise<IncidentMessage[]> {
    return firstValueFrom(
      this.http.get<IncidentMessage[]>(`/api/incidents/${incidentId}/messages/`, {
        withCredentials: true,
      }),
    );
  }

  async sendIncidentMessage(incidentId: string, message: string): Promise<IncidentMessage> {
    return firstValueFrom(
      this.http.post<IncidentMessage>(
        `/api/incidents/${incidentId}/messages/`,
        { message },
        { withCredentials: true },
      ),
    );
  }

  // Responders
  async fetchResponders(incidentId?: string): Promise<ResponderProfile[]> {
    let params = new HttpParams();
    if (incidentId) params = params.set('incident_id', incidentId);
    const list = await firstValueFrom(
      this.http.get<ResponderProfile[]>('/api/responders/', { params, withCredentials: true }),
    );
    if (!incidentId) {
      this.responders.set(list);
    }
    return list;
  }

  async fetchMyResponder(): Promise<void> {
    const prof = await firstValueFrom(
      this.http.get<ResponderProfile>('/api/responders/me/', { withCredentials: true }),
    );
    this.myResponder.set(prof);
  }

  async updateMyAvailability(availability: ResponderProfile['availability']): Promise<void> {
    const updated = await firstValueFrom(
      this.http.patch<ResponderProfile>(
        '/api/responders/me/availability/',
        { availability },
        { withCredentials: true },
      ),
    );
    this.myResponder.set(updated);
    await this.fetchResponders();
  }

  async updateMyLocation(latitude: number, longitude: number): Promise<void> {
    const updated = await firstValueFrom(
      this.http.patch<ResponderProfile>(
        '/api/responders/me/location/',
        { latitude, longitude },
        { withCredentials: true },
      ),
    );
    this.myResponder.set(updated);
    await Promise.all([this.fetchResponders(), this.fetchIncidents()]);
  }

  async createResponder(body: Record<string, unknown>): Promise<ResponderProfile> {
    const created = await firstValueFrom(
      this.http.post<ResponderProfile>('/api/responders/', body, { withCredentials: true }),
    );
    await Promise.all([this.fetchResponders(), this.fetchDashboardStats()]);
    return created;
  }

  async deleteResponder(id: string): Promise<void> {
    await firstValueFrom(
      this.http.delete(`/api/responders/${id}/`, { withCredentials: true }),
    );
    await Promise.all([this.fetchResponders(), this.fetchDashboardStats()]);
  }

  // Announcements
  async fetchActiveAnnouncements(): Promise<void> {
    const list = await firstValueFrom(
      this.http.get<Announcement[]>('/api/announcements/active/', { withCredentials: true }),
    );
    this.activeAnnouncements.set(list);
  }

  async fetchAllAnnouncements(): Promise<void> {
    const list = await firstValueFrom(
      this.http.get<Announcement[]>('/api/announcements/', { withCredentials: true }),
    );
    this.announcements.set(list);
  }

  async createAnnouncement(body: {
    title: string;
    message: string;
    target_audience: string;
    target_zone_id: string;
    is_active: boolean;
  }): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/announcements/', body, { withCredentials: true }),
    );
    await Promise.all([this.fetchAllAnnouncements(), this.fetchActiveAnnouncements()]);
  }

  async toggleAnnouncement(id: string, is_active: boolean): Promise<void> {
    await firstValueFrom(
      this.http.patch(`/api/announcements/${id}/`, { is_active }, { withCredentials: true }),
    );
    await Promise.all([this.fetchAllAnnouncements(), this.fetchActiveAnnouncements()]);
  }

  async deleteAnnouncement(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/announcements/${id}/`, { withCredentials: true }));
    await Promise.all([this.fetchAllAnnouncements(), this.fetchActiveAnnouncements()]);
  }

  // Notifications
  async fetchNotifications(): Promise<void> {
    const res = await firstValueFrom(
      this.http.get<{ items: AppNotification[]; unread_count: number }>('/api/notifications/', {
        withCredentials: true,
      }),
    );
    this.notifications.set(res.items);
    this.unreadCount.set(res.unread_count);
  }

  async markNotificationRead(id: string): Promise<void> {
    await firstValueFrom(
      this.http.patch(`/api/notifications/${id}/read/`, {}, { withCredentials: true }),
    );
    await this.fetchNotifications();
  }

  async markAllNotificationsRead(): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/notifications/read-all/', {}, { withCredentials: true }),
    );
    await this.fetchNotifications();
  }

  // Hotlines & Evacuation Centers
  async fetchHotlines(): Promise<void> {
    const list = await firstValueFrom(this.http.get<Hotline[]>('/api/hotlines/'));
    this.hotlines.set(list);
  }

  async createHotline(body: Partial<Hotline>): Promise<void> {
    await firstValueFrom(this.http.post('/api/hotlines/', body, { withCredentials: true }));
    await this.fetchHotlines();
  }

  async deleteHotline(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/hotlines/${id}/`, { withCredentials: true }));
    await this.fetchHotlines();
  }

  async fetchEvacuationCenters(): Promise<void> {
    const list = await firstValueFrom(
      this.http.get<EvacuationCenter[]>('/api/evacuation-centers/'),
    );
    this.evacuationCenters.set(list);
  }

  async createEvacuationCenter(body: Partial<EvacuationCenter>): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/evacuation-centers/', body, { withCredentials: true }),
    );
    await this.fetchEvacuationCenters();
  }

  async updateEvacuationCenter(
    id: string,
    patch: Partial<EvacuationCenter>,
  ): Promise<void> {
    await firstValueFrom(
      this.http.patch(`/api/evacuation-centers/${id}/`, patch, { withCredentials: true }),
    );
    await Promise.all([this.fetchEvacuationCenters(), this.fetchDashboardStats()]);
  }

  // Residents Admin
  async fetchResidents(): Promise<void> {
    const list = await firstValueFrom(
      this.http.get<UserProfile[]>('/api/users/residents/', { withCredentials: true }),
    );
    this.residents.set(list);
  }

  async fetchStaffAccounts(): Promise<void> {
    const list = await firstValueFrom(
      this.http.get<StaffAccount[]>('/api/users/staff/', { withCredentials: true }),
    );
    this.staffAccounts.set(list);
  }

  async createStaffAccount(body: {
    username: string;
    password: string;
    role: 'RESPONDER' | 'ADMINISTRATOR';
    email: string;
    contact_number: string;
    specialization: string;
    assigned_area: string;
  }): Promise<void> {
    await firstValueFrom(
      this.http.post('/api/users/staff/', body, { withCredentials: true }),
    );
    await Promise.all([
      this.fetchStaffAccounts(),
      this.fetchResponders(),
      this.fetchDashboardStats(),
    ]);
  }

  async updateStaffAccount(
    userId: string,
    patch: { role?: 'RESPONDER' | 'ADMINISTRATOR'; is_active?: boolean; contact_number?: string },
  ): Promise<void> {
    await firstValueFrom(
      this.http.patch(`/api/users/staff/${userId}/`, patch, { withCredentials: true }),
    );
    await Promise.all([
      this.fetchStaffAccounts(),
      this.fetchResponders(),
      this.fetchDashboardStats(),
    ]);
  }

  async fetchPendingRegistrations(): Promise<void> {
    const list = await firstValueFrom(
      this.http.get<RegistrationApplication[]>('/api/users/registrations/', {
        withCredentials: true,
      }),
    );
    this.registrationApplications.set(list);
  }

  async decideRegistration(
    id: string,
    status: 'VERIFIED' | 'REJECTED',
    rejection_reason = '',
  ): Promise<void> {
    await firstValueFrom(
      this.http.post(`/api/users/registrations/${id}/decision/`, {
        status,
        rejection_reason,
      }, { withCredentials: true }),
    );
    await Promise.all([
      this.fetchPendingRegistrations(),
      this.fetchResidents(),
      this.fetchDashboardStats(),
    ]);
  }

  async verifyResidentId(
    userId: string,
    status: 'VERIFIED' | 'REJECTED',
    rejection_reason = '',
  ): Promise<void> {
    await firstValueFrom(
      this.http.patch(
        `/api/users/residents/${userId}/verify-id/`,
        { status, rejection_reason },
        { withCredentials: true },
      ),
    );
    await Promise.all([this.fetchResidents(), this.fetchDashboardStats()]);
  }

  async setResidentActive(userId: string, is_active: boolean): Promise<void> {
    await firstValueFrom(
      this.http.patch(
        `/api/users/residents/${userId}/active/`,
        { is_active },
        { withCredentials: true },
      ),
    );
    await this.fetchResidents();
  }

  // Stats, Check-ins, Activity Logs
  async fetchCheckIns(): Promise<void> {
    const list = await firstValueFrom(
      this.http.get<SafetyCheckIn[]>('/api/users/check-ins/', { withCredentials: true }),
    );
    this.checkIns.set(list);
  }

  async fetchDashboardStats(): Promise<void> {
    const s = await firstValueFrom(
      this.http.get<DashboardStats>('/api/dashboard/stats/', { withCredentials: true }),
    );
    this.stats.set(s);
  }

  async fetchActivityLogs(): Promise<void> {
    const list = await firstValueFrom(
      this.http.get<ActivityLog[]>('/api/activity-logs/', { withCredentials: true }),
    );
    this.activityLogs.set(list);
  }

  private openOfflineQueue(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB is unavailable.'));
        return;
      }
      const request = indexedDB.open('bignay-alert-offline', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('incidentQueue')) {
          db.createObjectStore('incidentQueue', { keyPath: 'id', autoIncrement: true });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  private async queueOfflineIncident(body: Record<string, unknown>): Promise<void> {
    const ownerUserId = this.profile()?.user_id;
    if (!ownerUserId) throw new Error('Sign in before saving an incident to the offline queue.');
    const db = await this.openOfflineQueue();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('incidentQueue', 'readwrite');
      tx.objectStore('incidentQueue').add({
        owner_user_id: ownerUserId,
        body,
        queued_at: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    await this.refreshOfflineQueueCount();
  }

  private async refreshOfflineQueueCount(): Promise<void> {
    try {
      const db = await this.openOfflineQueue();
      const ownerUserId = this.profile()?.user_id;
      const entries = await new Promise<Array<{ owner_user_id?: string }>>((resolve, reject) => {
        const tx = db.transaction('incidentQueue', 'readonly');
        const request = tx.objectStore('incidentQueue').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      db.close();
      this.offlineQueueCount.set(ownerUserId
        ? entries.filter((entry) => entry.owner_user_id === ownerUserId).length
        : 0);
    } catch {
      this.offlineQueueCount.set(0);
    }
  }

  async syncOfflineIncidentQueue(): Promise<void> {
    const ownerUserId = this.profile()?.user_id;
    if (!navigator.onLine || !ownerUserId) return;
    let db: IDBDatabase;
    try {
      db = await this.openOfflineQueue();
    } catch {
      return;
    }

    const entries = await new Promise<Array<{ id: number; body: Record<string, unknown>; owner_user_id?: string }>>(
      (resolve, reject) => {
        const tx = db.transaction('incidentQueue', 'readonly');
        const request = tx.objectStore('incidentQueue').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );

    for (const entry of entries.filter((item) => item.owner_user_id === ownerUserId)) {
      try {
        await firstValueFrom(
          this.http.post<Incident>('/api/incidents/', entry.body, { withCredentials: true }),
        );
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction('incidentQueue', 'readwrite');
          tx.objectStore('incidentQueue').delete(entry.id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } catch {
        break;
      }
    }
    db.close();
    await this.fetchIncidents();
    await this.refreshOfflineQueueCount();
  }

  getBrowserCoordinates(): Promise<{
    lat: number;
    lng: number;
    source: 'gps' | 'fallback';
    message: string;
  }>;
  getBrowserCoordinates(requireCurrentLocation: true): Promise<{
    lat: number | null;
    lng: number | null;
    source: 'gps' | 'unavailable';
    message: string;
  }>;
  getBrowserCoordinates(requireCurrentLocation = false): Promise<{
    lat: number | null;
    lng: number | null;
    source: 'gps' | 'fallback' | 'unavailable';
    message: string;
  }> {
    const unavailable = (message: string) =>
      requireCurrentLocation
        ? { lat: null, lng: null, source: 'unavailable' as const, message }
        : { lat: 14.7462, lng: 121.0045, source: 'fallback' as const, message };
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(unavailable('This browser does not support device location.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: Math.round(pos.coords.latitude * 1_000_000) / 1_000_000,
            lng: Math.round(pos.coords.longitude * 1_000_000) / 1_000_000,
            source: 'gps',
            message: 'Live device GPS acquired.',
          });
        },
        (error) => {
          const message =
            error.code === error.PERMISSION_DENIED
              ? 'Location access was denied. Allow location access in your browser and retry.'
              : error.code === error.POSITION_UNAVAILABLE
                ? 'Your device could not determine a location. Check GPS and retry.'
                : 'Location request timed out. Move to an area with a clearer signal and retry.';
          resolve(unavailable(message));
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      );
    });
  }
}
