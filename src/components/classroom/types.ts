export type ClassroomViewMode = 'video' | 'whiteboard';

export type WhiteboardTool = 'pen' | 'eraser';

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface WhiteboardStroke {
  id: string;
  authorId: string;
  tool: WhiteboardTool;
  color: string;
  width: number;
  points: NormalizedPoint[];
}

export interface LivePollOption {
  id: string;
  label: string;
}

export type LivePollKind = 'boolean' | 'multiple';

export interface LivePoll {
  id: string;
  question: string;
  kind: LivePollKind;
  options: LivePollOption[];
  votes: Record<string, string>; // voterId -> optionId
  createdBy: string;
  createdAt: string;
  closed: boolean;
}

export interface AttendanceSessionRecord {
  userId: string;
  userName: string;
  roleLabel: string;
  firstJoinedAt: string;
  lastJoinedMs: number | null;
  lastLeftAt: string;
  accumulatedSeconds: number;
  currentlyOnline: boolean;
}

export type ClassroomSignal =
  | {
      type: 'hand-raise';
      userId: string;
      userName: string;
      raised: boolean;
      timestamp: number;
    }
  | {
      type: 'lower-all-hands';
      byUserId: string;
    }
  | {
      type: 'mute-all-students';
      byUserId: string;
      byName: string;
    }
  | {
      type: 'wb-stroke';
      stroke: WhiteboardStroke;
    }
  | {
      type: 'wb-clear';
      byUserId: string;
    }
  | {
      type: 'wb-bg';
      imageDataUrl: string | null;
      byUserId: string;
    }
  | {
      type: 'wb-bg-chunk';
      transferId: string;
      index: number;
      total: number;
      chunk: string;
      byUserId: string;
    }
  | {
      type: 'wb-permission';
      allowStudentsDraw: boolean;
      byUserId: string;
    }
  | {
      type: 'poll-create';
      poll: LivePoll;
    }
  | {
      type: 'poll-vote';
      pollId: string;
      optionId: string;
      voterId: string;
    }
  | {
      type: 'poll-close';
      pollId: string;
    }
  | {
      type: 'state-sync-request';
      requesterId: string;
    }
  | {
      type: 'state-sync-response';
      targetId: string;
      allowStudentsDraw: boolean;
      strokes: WhiteboardStroke[];
      raisedHands: Record<string, boolean>;
      activePoll: LivePoll | null;
    };
