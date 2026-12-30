export type CaptureMode = 'self' | 'operator';

export type DeviceRole = 'operator' | 'kiosk';

export type ModalityKey = 'leftHand' | 'rightHand' | 'tongue' | 'voice';

export type QueueSessionStatus = 'waiting' | 'in_progress' | 'completed';

export type QueueStep =
  | 'waiting'
  | 'eight_fingers'
  | 'both_thumbs'
  | 'both_hands'
  | 'left_hand'
  | 'right_hand'
  | 'tongue'
  | 'voice'
  | 'uploading'
  | 'completed';

export interface QueueSessionRecord {
  id: string;
  subject_code: string;
  full_name: string;
  age?: number | null;
  gender?: string | null;
  phone?: string | null;
  notes?: string | null;
  status: QueueSessionStatus;
  current_step?: QueueStep | null;
  assigned_kiosk_id?: string | null;
  both_hands_path?: string | null;
  thumbs_path?: string | null;
  left_hand_path?: string | null;
  right_hand_path?: string | null;
  tongue_path?: string | null;
  voice_path?: string | null;
  capture_video_path?: string | null;
  quality_report?: Record<string, unknown> | null;
  created_by?: string | null;
  created_at: string;
  completed_at?: string | null;
}

export interface QualityMetrics {
  passed: boolean;
  sharpnessScore?: number;     // Laplacian variance (images)
  brightnessMean?: number;     // 0 - 255 pixel luminance (images)
  glareRatio?: number;         // % of saturated pixels in ROI (nails)
  ambientNoiseDbfs?: number;   // Pre-recording room noise (voice)
  peakDbfs?: number;           // Max volume to detect clipping (voice)
  activeSpeechSec?: number;    // Valid voiced duration (voice)
  jawOpenScore?: number;       // MediaPipe jawOpen blendshape (tongue)
  handedness?: 'Left' | 'Right';
  overrideReason?: string;     // Logged when operator overrides a gate
  landmarks?: number[][];      // Normalized [x, y, z] points for downstream cropping
  capturedAt: string;          // ISO timestamp
}

export interface ModalityAsset {
  localUri: string;
  remotePath?: string;
  metrics: QualityMetrics;
}

export interface ParticipantDemographics {
  age?: number;
  sex?: 'female' | 'male' | 'other' | 'prefer_not_to_say';
  consentGiven: boolean;
}

export interface CollectionSession {
  sessionId: string;
  subjectId: string;
  collectorId: string;
  mode: CaptureMode;
  deviceModel: string;
  demographics?: ParticipantDemographics;
  status: 'in_progress' | 'queued_for_upload' | 'synced';
  createdAt: string;
  updatedAt: string;
  leftHand?: ModalityAsset;
  rightHand?: ModalityAsset;
  tongue?: ModalityAsset;
  voice?: ModalityAsset;
}

export interface ValidationCheckItem {
  key: string;
  label: string;
  passed: boolean;
  detail?: string;
}

export type RootStackParamList = {
  Auth: undefined;
  RoleSelect: undefined;
  OperatorDashboard: undefined;
  KioskQueue: undefined;
  KioskCapture: { queueSession: QueueSessionRecord };
  HomeDashboard: undefined;
  ParticipantSetup: undefined;
  LeftHand: { isRetake?: boolean } | undefined;
  RightHand: { isRetake?: boolean } | undefined;
  TongueCapture: { isRetake?: boolean } | undefined;
  VoiceCapture: { isRetake?: boolean } | undefined;
  SessionReview: undefined;
  UploadComplete: undefined;
};
