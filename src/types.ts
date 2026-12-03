export interface Booking {
  start: number; // minutes from midnight (0-1440)
  end: number;
  title: string;
  owner: string;
}

export interface Room {
  id: string;
  name: string;
  building: string;
  capacity: number;
  blocked: boolean;
  blockReason?: string;
  bookings: Booking[];
}

export interface CheckItem {
  label: string;
  passed: boolean;
  detail: string;
}

export interface CheckResult {
  available: boolean;
  reasons: string[];
  checks: CheckItem[];
}
