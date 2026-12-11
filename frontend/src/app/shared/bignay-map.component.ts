import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { EvacuationCenter, Incident, ResponderProfile, Zone } from '../core/models';

const MIN_LAT = 14.7405;
const MAX_LAT = 14.7535;
const MIN_LNG = 120.9985;
const MAX_LNG = 121.0138;
const WIDTH = 640;
const HEIGHT = 380;

@Component({
  selector: 'app-bignay-map',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div style="display:flex; flex-direction:column; gap:10px;">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
        <div class="meta-line">
          <span>Barangay Bignay Spatial Grid</span>
          <span aria-hidden="true">·</span>
          <span>Incidents ({{ incidents.length }})</span>
          <span aria-hidden="true">·</span>
          <span>Responders ({{ responders.length }})</span>
          <span aria-hidden="true">·</span>
          <span>Evac Centers ({{ evacuationCenters.length }})</span>
        </div>
        @if (pickMode) {
          <span class="status-text status-info">Click map to set GPS pin</span>
        }
      </div>

      <svg
        [attr.viewBox]="'0 0 ' + width + ' ' + height"
        style="width:100%; height:auto; max-height:420px; border:1px solid var(--border-hairline); border-radius:8px; background:#f8fafc; cursor:crosshair; display:block;"
        (click)="onSvgClick($event)"
        role="img"
        aria-label="Barangay Bignay emergency tactical map"
      >
        <!-- Subtle coordinate grid -->
        @for (gx of gridX; track gx) {
          <line [attr.x1]="gx" y1="0" [attr.x2]="gx" [attr.y2]="height" stroke="#e2e8f0" stroke-width="1" />
        }
        @for (gy of gridY; track gy) {
          <line x1="0" [attr.y1]="gy" [attr.x2]="width" [attr.y2]="gy" stroke="#e2e8f0" stroke-width="1" />
        }

        <!-- Tullahan Creek reference -->
        <path
          d="M 20 340 Q 170 290, 290 315 T 620 260"
          fill="none"
          stroke="#93c5fd"
          stroke-width="7"
          stroke-linecap="round"
        />
        <text x="190" y="335" font-size="10" fill="#2563eb" font-family="DM Sans, sans-serif">Tullahan Creek</text>

        <!-- Main Bignay Road corridor -->
        <path
          d="M 45 210 L 295 190 L 580 230"
          fill="none"
          stroke="#cbd5e1"
          stroke-width="6"
          stroke-linecap="round"
        />
        <text x="330" y="185" font-size="10" fill="#475569" font-family="DM Sans, sans-serif">Bignay Road</text>

        <!-- Geographic Zones -->
        @for (z of zones; track z.id) {
          <g>
            <circle
              [attr.cx]="projectLng(z.center_lng)"
              [attr.cy]="projectLat(z.center_lat)"
              [attr.r]="zoneRadiusPx(z.radius_meters)"
              [attr.fill]="zoneFill(z.risk_level)"
              [attr.stroke]="zoneStroke(z.risk_level)"
              stroke-width="1.2"
              stroke-dasharray="4 3"
            />
            <text
              [attr.x]="projectLng(z.center_lng)"
              [attr.y]="projectLat(z.center_lat) - zoneRadiusPx(z.radius_meters) + 14"
              text-anchor="middle"
              font-size="10"
              font-weight="600"
              fill="#334155"
              font-family="Plus Jakarta Sans, sans-serif"
            >
              {{ z.code }}
            </text>
          </g>
        }

        <!-- Active Dispatch Route Line -->
        @if (selectedIncident && assignedResponderForSelected()) {
          <line
            [attr.x1]="projectLng(assignedResponderForSelected()!.longitude)"
            [attr.y1]="projectLat(assignedResponderForSelected()!.latitude)"
            [attr.x2]="projectLng(selectedIncident.longitude ?? 121.0045)"
            [attr.y2]="projectLat(selectedIncident.latitude ?? 14.7462)"
            stroke="#2563eb"
            stroke-width="2.5"
            stroke-dasharray="6 4"
          />
        }

        <!-- Evacuation Centers -->
        @for (ec of evacuationCenters; track ec.id) {
          <g>
            <rect
              [attr.x]="projectLng(ec.longitude) - 7"
              [attr.y]="projectLat(ec.latitude) - 7"
              width="14"
              height="14"
              rx="3"
              [attr.fill]="ec.status === 'OPEN' ? '#16a34a' : '#64748b'"
              stroke="#ffffff"
              stroke-width="1.5"
            />
            <text
              [attr.x]="projectLng(ec.longitude)"
              [attr.y]="projectLat(ec.latitude) + 3.5"
              text-anchor="middle"
              font-size="9"
              font-weight="700"
              fill="#ffffff"
            >
              E
            </text>
            <text
              [attr.x]="projectLng(ec.longitude) + 11"
              [attr.y]="projectLat(ec.latitude) + 3"
              font-size="9.5"
              fill="#166534"
              font-weight="600"
            >
              {{ ec.name.split(' ')[0] }} Evac
            </text>
          </g>
        }

        <!-- Responders -->
        @for (r of responders; track r.id) {
          <g>
            <polygon
              [attr.points]="responderTriangle(projectLng(r.longitude), projectLat(r.latitude))"
              [attr.fill]="r.availability === 'AVAILABLE' ? '#0f172a' : r.availability === 'OFFLINE' ? '#94a3b8' : '#2563eb'"
              stroke="#ffffff"
              stroke-width="1.5"
            />
            <text
              [attr.x]="projectLng(r.longitude) + 10"
              [attr.y]="projectLat(r.latitude) - 6"
              font-size="9.5"
              font-weight="600"
              fill="#0f172a"
            >
              {{ r.username }}
            </text>
          </g>
        }

        <!-- Incidents -->
        @for (inc of incidents; track inc.id) {
          @if (inc.latitude != null && inc.longitude != null) {
            <g style="cursor:pointer;" (click)="onSelectIncident($event, inc)">
              <circle
                [attr.cx]="projectLng(inc.longitude)"
                [attr.cy]="projectLat(inc.latitude)"
                [attr.r]="selectedIncident?.id === inc.id ? 11 : 8"
                [attr.fill]="incidentColor(inc)"
                [attr.stroke]="selectedIncident?.id === inc.id ? '#0f172a' : '#ffffff'"
                stroke-width="2"
              />
              <text
                [attr.x]="projectLng(inc.longitude)"
                [attr.y]="projectLat(inc.latitude) + 3"
                text-anchor="middle"
                font-size="9"
                font-weight="700"
                fill="#ffffff"
              >
                !
              </text>
              <text
                [attr.x]="projectLng(inc.longitude) + 12"
                [attr.y]="projectLat(inc.latitude) + 4"
                font-size="10"
                font-weight="600"
                fill="#0f172a"
              >
                {{ inc.incident_type }} ({{ inc.id }})
              </text>
            </g>
          }
        }

        <!-- Picked Pin Preview -->
        @if (pickedLat != null && pickedLng != null && !isOutsideMap(pickedLat, pickedLng)) {
          <g>
            <circle
              [attr.cx]="projectLng(pickedLng)"
              [attr.cy]="projectLat(pickedLat)"
              r="9"
              fill="none"
              stroke="#dc2626"
              stroke-width="2.5"
            />
            <circle
              [attr.cx]="projectLng(pickedLng)"
              [attr.cy]="projectLat(pickedLat)"
              r="3.5"
              fill="#dc2626"
            />
          </g>
        } @else if (pickedLat != null && pickedLng != null) {
          <g>
            <circle
              [attr.cx]="projectLng(pickedLng)"
              [attr.cy]="projectLat(pickedLat)"
              r="9"
              fill="#dc2626"
              stroke="#ffffff"
              stroke-width="2"
            />
            <text
              [attr.x]="projectLng(pickedLng) + 12"
              [attr.y]="projectLat(pickedLat) + 4"
              font-size="10"
              font-weight="700"
              fill="#b91c1c"
            >
              GPS outside map
            </text>
          </g>
        }
      </svg>

      @if (pickedLat != null && pickedLng != null && isOutsideMap(pickedLat, pickedLng)) {
        <div class="banner-warn">
          Device location is outside the displayed Barangay Bignay map area. Exact coordinates:
          {{ pickedLat }}, {{ pickedLng }}.
        </div>
      }

      <div class="meta-line">
        <span>Red Circle: Critical / SOS</span>
        <span aria-hidden="true">·</span>
        <span>Amber Circle: Active Incident</span>
        <span aria-hidden="true">·</span>
        <span>Triangle: Responder Unit</span>
        <span aria-hidden="true">·</span>
        <span>Green Square [E]: Evacuation Center</span>
      </div>
    </div>
  `,
})
export class BignayMapComponent {
  @Input() zones: Zone[] = [];
  @Input() incidents: Incident[] = [];
  @Input() responders: ResponderProfile[] = [];
  @Input() evacuationCenters: EvacuationCenter[] = [];
  @Input() selectedIncident: Incident | null = null;
  @Input() pickMode = false;
  @Input() pickedLat: number | null = null;
  @Input() pickedLng: number | null = null;

  @Output() incidentSelected = new EventEmitter<Incident>();
  @Output() coordinatePicked = new EventEmitter<{ lat: number; lng: number }>();

  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly gridX = [80, 160, 240, 320, 400, 480, 560];
  readonly gridY = [76, 152, 228, 304];

  projectLng(lng: number): number {
    const ratio = (lng - MIN_LNG) / (MAX_LNG - MIN_LNG);
    return Math.max(18, Math.min(WIDTH - 18, ratio * WIDTH));
  }

  projectLat(lat: number): number {
    const ratio = (MAX_LAT - lat) / (MAX_LAT - MIN_LAT);
    return Math.max(18, Math.min(HEIGHT - 18, ratio * HEIGHT));
  }

  zoneRadiusPx(meters: number): number {
    return Math.max(36, Math.min(82, meters / 8));
  }

  isOutsideMap(lat: number, lng: number): boolean {
    return lat < MIN_LAT || lat > MAX_LAT || lng < MIN_LNG || lng > MAX_LNG;
  }

  zoneFill(risk: string): string {
    if (risk === 'HIGH') return 'rgba(220, 38, 38, 0.08)';
    if (risk === 'MODERATE') return 'rgba(217, 119, 6, 0.07)';
    return 'rgba(15, 23, 42, 0.04)';
  }

  zoneStroke(risk: string): string {
    if (risk === 'HIGH') return '#fca5a5';
    if (risk === 'MODERATE') return '#fcd34d';
    return '#cbd5e1';
  }

  incidentColor(inc: Incident): string {
    if (inc.status === 'COMPLETED' || inc.status === 'CANCELLED' || inc.status === 'REJECTED') {
      return '#64748b';
    }
    if (inc.is_sos || inc.priority === 'CRITICAL') return '#dc2626';
    if (inc.priority === 'HIGH') return '#d97706';
    return '#2563eb';
  }

  responderTriangle(x: number, y: number): string {
    return `${x},${y - 8} ${x - 7},${y + 6} ${x + 7},${y + 6}`;
  }

  assignedResponderForSelected(): ResponderProfile | null {
    if (!this.selectedIncident?.assigned_responder_id) return null;
    return (
      this.responders.find((r) => r.id === this.selectedIncident?.assigned_responder_id) || null
    );
  }

  onSelectIncident(ev: Event, inc: Incident): void {
    ev.stopPropagation();
    this.incidentSelected.emit(inc);
  }

  onSvgClick(ev: MouseEvent): void {
    if (!this.pickMode) return;
    const svg = ev.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const xRatio = (ev.clientX - rect.left) / rect.width;
    const yRatio = (ev.clientY - rect.top) / rect.height;
    const lng = Math.round((MIN_LNG + xRatio * (MAX_LNG - MIN_LNG)) * 1_000_000) / 1_000_000;
    const lat = Math.round((MAX_LAT - yRatio * (MAX_LAT - MIN_LAT)) * 1_000_000) / 1_000_000;
    this.coordinatePicked.emit({ lat, lng });
  }
}
