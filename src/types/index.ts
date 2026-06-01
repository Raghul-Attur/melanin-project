// A single frame reading from the Python service
export interface FrameReading {
    L: number;
    a: number;
    b: number;
    undertone: "warm" | "cool" | "olive" | "neutral";
    pixel_count: number;
    rejection_rate?: number;
  }
  
  // Consensus result after aggregating all frames
  export interface SkinToneReading {
    L: number;
    a: number;
    b: number;
    undertone: {
      dominant: "warm" | "cool" | "olive" | "neutral";
      probabilities: Record<string, number>;
      confidence: number;
    };
    mst_estimate: number;        // estimated Monk Skin Tone 1–10
    confidence: number;          // 0–100
    frames_used: number;
    frames_discarded: number;
  }
  
  // A single foundation shade from the database
  export interface ShadeMatch {
    brand: string;
    product: string;
    shade_name: string;
    shade_number: string;
    swatch_lab: { L: number; a: number; b: number };
    undertone: string;
    finish: string;
    coverage: string;
    delta_e: number;             // colour distance from user's reading
    match_score: number;         // 0–100 overall rating
    rating: "A" | "B" | "C" | "D";
    available_nykaa: boolean;
    available_amazon_in: boolean;
    nykaa_url?: string;
    price_inr?: number;
  }
  
  // Full API response
  export interface AnalysisResult {
    skin_tone: SkinToneReading;
    matches: ShadeMatch[];       // top 5, sorted by match_score
    analysed_at: string;         // ISO timestamp
    session_id: string;          // ephemeral — not stored server side
  }
  
  // Frame quality assessment
  export interface FrameQuality {
    usable: boolean;
    reason?: "too_dark" | "too_bright" | "too_warm_light" | "blurry" | "no_face";
    luminance?: number;
    sharpness?: number;
  }
  
  // Capture session state
  export type CaptureStep =
    | "permissions"
    | "guidance_outdoor"
    | "capturing_outdoor"
    | "guidance_window"
    | "capturing_window"
    | "guidance_indoor"
    | "capturing_indoor"
    | "processing"
    | "done";

// Add to existing types
export type CameraPermissionState =
  | "idle"
  | "requesting"
  | "granted"
  | "denied"
  | "unavailable";