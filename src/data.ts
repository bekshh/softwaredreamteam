import type { Room } from '@/types';

export const SAMPLE_ROOMS: Room[] = [
  {
    id: 'a-101',
    name: 'Room A-101',
    building: 'Engineering Block',
    capacity: 40,
    blocked: false,
    bookings: [
      { start: 540, end: 600, title: 'Calculus 101', owner: 'Prof. Nguyen' },
      { start: 780, end: 840, title: 'Physics Lab', owner: 'Prof. Okafor' },
      { start: 1020, end: 1080, title: 'Study Group', owner: 'Student Council' },
    ],
  },
  {
    id: 'b-204',
    name: 'Room B-204',
    building: 'Science Wing',
    capacity: 25,
    blocked: true,
    blockReason: 'Scheduled maintenance — HVAC replacement',
    bookings: [
      { start: 600, end: 660, title: 'Chemistry Seminar', owner: 'Prof. Liang' },
    ],
  },
  {
    id: 'c-310',
    name: 'Room C-310',
    building: 'Humanities Hall',
    capacity: 60,
    blocked: false,
    bookings: [
      { start: 600, end: 660, title: 'World History', owner: 'Prof. Martinez' },
      { start: 900, end: 960, title: 'Ethics Lecture', owner: 'Prof. Sandberg' },
    ],
  },
  {
    id: 'auditorium',
    name: 'Grand Auditorium',
    building: 'Main Building',
    capacity: 300,
    blocked: false,
    bookings: [
      { start: 480, end: 540, title: 'Morning Assembly', owner: 'Dean Office' },
      { start: 1140, end: 1200, title: 'Guest Lecture Series', owner: 'Events Team' },
    ],
  },
];
