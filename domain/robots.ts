// All values here belong to the training fleet. No physical device transport is configured.
export const fleet = [
  { id: 'SIM-01', boxes: 2, kg: 8, battery: 78 },
  { id: 'SIM-02', boxes: 6, kg: 30, battery: 92 },
  { id: 'SIM-03', boxes: 12, kg: 80, battery: 86 },
] as const;
export const scenarios = {
  normal: '정상 운행',
  delay: '일시 지연',
  blocked: '경로 차단',
  offline: '통신 끊김',
};
export type Scenario = keyof typeof scenarios;
export const phases = {
  loading: '적재 확인',
  moving: '모의 이동 중',
  waiting: '재연결 대기',
  arrived: '도착 · 인계 대기',
  stopped: '운행 중지',
  verified: '모의 인계 완료',
  human: '사람에게 전환',
  cancelled: '모의운행 취소',
  changed: '원본 주문 변경',
};
export type Phase = keyof typeof phases;
export const reasons = {
  none: '',
  blocked: '경로 차단',
  offline: '통신 끊김',
  operator: '관리자 중지',
  timeout: '인계 시간 초과',
  mismatch: '인계 번호 불일치',
  expired: '적재 시간 초과',
};
export type Reason = keyof typeof reasons;
export const commands = {
  create: '로봇 자동 배차',
  load: '박스 적재',
  stop: '일시 중지',
  retry: '다시 진행',
  replace: '로봇 교체',
  human: '사람에게 전환',
  cancel: '모의운행 취소',
  verify: '인계 확인',
  tick: '운행 상태 갱신',
};
export type Command = keyof typeof commands;
export interface Cargo {
  boxes: number;
  weight: number;
}
export interface Run extends Cargo {
  id: string;
  orderId: string | null;
  reference: string;
  robot: string;
  loaded: number;
  phase: Phase;
  scenario: Scenario;
  reason: Reason;
  started: number;
  progress: number;
  failures: number;
  pin: string;
  revision: string;
  created: number;
  updated: number;
}
export interface RobotEvent {
  runId: string;
  action: Command;
  robot: string;
  phase: Phase;
  reason: Reason;
  loaded: number;
  at: number;
}
export interface RobotBoardData {
  runs: Run[];
  events: RobotEvent[];
  now: number;
}
export function active(phase: Phase) {
  return !['verified', 'human', 'cancelled', 'changed'].includes(phase);
}
export function selectUnit(cargo: Cargo, occupied: string[]) {
  return fleet.find(
    (unit) =>
      !occupied.includes(unit.id) &&
      cargo.boxes <= unit.boxes &&
      cargo.weight <= unit.kg,
  );
}
export const travelMs = 15000,
  handoverMs = 90000,
  loadMs = 600000;
export type Position = Pick<Run, 'phase' | 'progress' | 'reason'>;
export interface RobotAdapter {
  position: (run: Run, now: number) => Position;
}
// Recover from a sleeping tab using elapsed server time, never the number of UI refreshes.
export const simulatedFleet: RobotAdapter = {
  position(run, now) {
    const { phase, progress, reason, scenario } = run;
    if (phase === 'loading' && now - run.updated >= loadMs)
      return { phase: 'stopped', progress, reason: 'expired' };
    if (!['moving', 'waiting', 'arrived'].includes(phase))
      return { phase, progress, reason };
    const elapsed = Math.max(0, now - run.started);
    if (scenario === 'blocked' && elapsed >= 6000)
      return { phase: 'stopped', progress: 40, reason: 'blocked' };
    if (scenario === 'offline' && elapsed >= 5000) {
      return elapsed >= 10000
        ? { phase: 'stopped', progress: 33, reason: 'offline' }
        : { phase: 'waiting', progress: 33, reason: 'none' };
    }
    if (scenario === 'delay' && elapsed >= 5000 && elapsed < 9000)
      return { phase: 'waiting', progress: 33, reason: 'none' };
    const moving =
      elapsed - (scenario === 'delay' && elapsed >= 9000 ? 4000 : 0);
    if (moving >= travelMs + handoverMs)
      return { phase: 'stopped', progress: 100, reason: 'timeout' };
    if (moving >= travelMs)
      return { phase: 'arrived', progress: 100, reason: 'none' };
    return {
      phase: 'moving',
      progress: Math.floor((100 * moving) / travelMs),
      reason: 'none',
    };
  },
};
export function battery(run: Run) {
  const unit = fleet.find((u) => u.id === run.robot);
  return Math.max(
    0,
    (unit?.battery ?? 0) -
      Math.round(run.progress * (0.09 + run.weight / 2000)),
  );
}
export function timeLeft(run: Run, now: number) {
  return Math.max(
    0,
    Math.ceil(
      (run.started +
        travelMs +
        (run.scenario === 'delay' ? 4000 : 0) +
        handoverMs -
        now) /
        1000,
    ),
  );
}
