import { isAdminRole } from './app-role-access';

describe('admin role selection', () => {
  it('identifies only administrator accounts for the web dashboard', () => {
    expect(isAdminRole('ADMINISTRATOR')).toBe(true);
    expect(isAdminRole('RESIDENT')).toBe(false);
    expect(isAdminRole('RESPONDER')).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
  });
});
