import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import type {
  AppInfo,
  BgModel,
  ConvertOptions,
  ImageFile,
  Job,
  ModelProgress,
  ModelStatus,
  Settings,
  WindowEffect
} from '../shared/types'
import type { JobsPatch } from '../shared/jobs'

type Unsub = () => void

function on<T extends unknown[]>(channel: string, cb: (...args: T) => void): Unsub {
  const listener = (_e: IpcRendererEvent, ...args: unknown[]): void => cb(...(args as T))
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api = {
  platform: process.platform as string,

  getAppInfo: (): Promise<AppInfo> => ipcRenderer.invoke('app:info'),
  getSettings: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch: Partial<Settings>): Promise<Settings> => ipcRenderer.invoke('settings:save', patch),

  /** Absolute path of a File from a drop or paste event (File.path no longer exists in Chromium). */
  pathForFile: (file: File): string => webUtils.getPathForFile(file),
  probeFiles: (paths: string[]): Promise<ImageFile[]> => ipcRenderer.invoke('files:probe', paths),
  previewFile: (file: string, size?: number): Promise<string> => ipcRenderer.invoke('files:preview', file, size),
  pickFiles: (): Promise<string[]> => ipcRenderer.invoke('files:pick'),
  pickFolder: (): Promise<string[]> => ipcRenderer.invoke('files:pick-folder'),
  readClipboardImage: (): Promise<string | null> => ipcRenderer.invoke('clipboard:read-image'),
  onFilesOpen: (cb: (paths: string[]) => void): Unsub => on<[string[]]>('files:open', cb),

  addJobs: (inputs: { fileId: string; path: string }[], options: ConvertOptions): Promise<Job[]> =>
    ipcRenderer.invoke('jobs:add', inputs, options),
  listJobs: (): Promise<Job[]> => ipcRenderer.invoke('jobs:list'),
  cancelJob: (id: string): Promise<void> => ipcRenderer.invoke('jobs:cancel', id),
  cancelAll: (): Promise<void> => ipcRenderer.invoke('jobs:cancel-all'),
  retryJob: (id: string): Promise<void> => ipcRenderer.invoke('jobs:retry', id),
  removeJob: (id: string): Promise<void> => ipcRenderer.invoke('jobs:remove', id),
  clearFinished: (): Promise<void> => ipcRenderer.invoke('jobs:clear-finished'),
  onJobsUpdate: (cb: (patch: JobsPatch) => void): Unsub => on<[JobsPatch]>('jobs:update', cb),

  modelStatus: (model: BgModel): Promise<ModelStatus> => ipcRenderer.invoke('model:status', model),
  ensureModel: (model: BgModel): Promise<ModelStatus> => ipcRenderer.invoke('model:ensure', model),
  onModelProgress: (cb: (p: ModelProgress) => void): Unsub => on<[ModelProgress]>('model:progress', cb),

  openPath: (p: string): Promise<string> => ipcRenderer.invoke('shell:open-path', p),
  showInFolder: (p: string): Promise<void> => ipcRenderer.invoke('shell:show-in-folder', p),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:open-external', url),
  chooseDirectory: (): Promise<string | null> => ipcRenderer.invoke('dialog:choose-dir'),

  windowMinimize: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
  windowToggleMaximize: (): Promise<void> => ipcRenderer.invoke('window:toggle-maximize'),
  windowClose: (): Promise<void> => ipcRenderer.invoke('window:close'),
  windowIsMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:is-maximized'),
  onWindowMaximized: (cb: (max: boolean) => void): Unsub => on<[boolean]>('window:maximized', cb),
  /** The material the window is really drawn with; differs from the setting when unsupported. */
  windowEffect: (): Promise<WindowEffect> => ipcRenderer.invoke('window:effect'),
  onWindowEffect: (cb: (e: WindowEffect) => void): Unsub => on<[WindowEffect]>('window:effect', cb)
}

contextBridge.exposeInMainWorld('api', api)

export type Api = typeof api
