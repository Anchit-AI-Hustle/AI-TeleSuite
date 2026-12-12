"use client";

export interface VoiceSample {
  id: string;
  name: string;
}

// Curated list of Google Cloud voices focused on Indian English, Hindi,
// Indian regional languages, and standard US/UK English.
export const GOOGLE_PRESET_VOICES: VoiceSample[] = [
    // English (India)
    { id: "en-IN-Wavenet-A", name: "English (India) - Female" },
    { id: "en-IN-Wavenet-B", name: "English (India) - Male" },

    // Hindi (India)
    { id: "hi-IN-Wavenet-A", name: "Hindi (India) - Female" },
    { id: "hi-IN-Wavenet-B", name: "Hindi (India) - Male" },

    // Regional Indian Languages
    { id: "ta-IN-Wavenet-A", name: "Tamil (India) - Female" },
    { id: "ta-IN-Wavenet-B", name: "Tamil (India) - Male" },
    { id: "te-IN-Standard-A", name: "Telugu (India) - Female" },
    { id: "te-IN-Standard-B", name: "Telugu (India) - Male" },
    { id: "bn-IN-Wavenet-A", name: "Bengali (India) - Female" },
    { id: "bn-IN-Wavenet-B", name: "Bengali (India) - Male" },
    { id: "mr-IN-Wavenet-A", name: "Marathi (India) - Female" },
    { id: "mr-IN-Wavenet-B", name: "Marathi (India) - Male" },
    { id: "kn-IN-Wavenet-A", name: "Kannada (India) - Female" },
    { id: "kn-IN-Wavenet-B", name: "Kannada (India) - Male" },
    { id: "gu-IN-Wavenet-A", name: "Gujarati (India) - Female" },
    { id: "gu-IN-Wavenet-B", name: "Gujarati (India) - Male" },
    { id: "ml-IN-Wavenet-A", name: "Malayalam (India) - Female" },
    { id: "ml-IN-Wavenet-B", name: "Malayalam (India) - Male" },
    { id: "pa-IN-Wavenet-A", name: "Punjabi (India) - Female" },
    { id: "pa-IN-Wavenet-B", name: "Punjabi (India) - Male" },

    // Standard English (US / UK)
    { id: "en-US-Wavenet-F", name: "English (US) - Female" },
    { id: "en-US-Wavenet-D", name: "English (US) - Male" },
    { id: "en-GB-Wavenet-A", name: "English (UK) - Female" },
    { id: "en-GB-Wavenet-B", name: "English (UK) - Male" },
];


export const SAMPLE_TEXT = "Hello, this is a sample of the selected voice that you can listen to for a preview.";
