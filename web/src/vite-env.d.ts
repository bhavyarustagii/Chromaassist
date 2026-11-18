/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the ChromaAssist API, e.g. http://localhost:3001. Leave empty to store profiles on this device only. */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
