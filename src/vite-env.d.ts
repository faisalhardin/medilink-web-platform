/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_GOOGLE_CLIENT_ID: string
    readonly VITE_MEDILINK_API_BASE_URL: string
    /** Set to "true" to show the Rooms clinical switch (SH-2). */
    readonly VITE_ROOM_CLINICAL_SWITCH?: string
  }
  
  interface ImportMeta {
    readonly env: ImportMetaEnv
  }