import type { Role, Member } from './types';
export type RegistrationStatus = 'pending' | 'approved' | 'rejected';
export const signupRoles = [
  { value: 'merchant', label: '화주·업주' },
  { value: 'driver', label: '기사' },
  { value: 'admin', label: '관리자' },
];
export const countries = [
  { value: 'KR', label: '한국' },
  { value: 'CN', label: '중국' },
  { value: 'VN', label: '베트남' },
  { value: 'US', label: '미국' },
];
export const registrationLabels = {
  pending: '승인 대기',
  approved: '승인 완료',
  rejected: '반려',
};
export interface Registration {
  userId: string;
  name: string;
  email: string;
  role: Role;
  company: string;
  phone: string;
  address: string;
  country: string;
  businessNumber: string;
  vehicle: string;
  note: string;
  status: RegistrationStatus;
  partnerId: string | null;
  reviewNote: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  revision: string;
}
export interface SignupState {
  user: { displayName: string; email: string };
  member: Member | null;
  application: Registration | null;
}
export interface RegisteredMember extends Member {
  partnerName: string | null;
  phone: string | null;
  country: string | null;
  company: string | null;
  businessNumber: string | null;
  joinedAt: string | null;
  orderCount: number;
  pendingOrders: number;
}
export interface MemberDirectory {
  members: RegisteredMember[];
  total: number;
  page: number;
}
