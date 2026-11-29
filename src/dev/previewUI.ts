export type CameraPreset = 'front' | 'side' | 'threeQuarter' | 'back' | 'top' | 'fullBody';

export interface PreviewState {
  legacySdf: boolean;
  objModel: boolean;
  bakedModel: boolean;
  componentColors: boolean;
  outline: boolean;
  body: boolean;
  hair: boolean;
  collar: boolean;
  faceMap: boolean;
  hairMask: boolean;
  autoBlink: boolean;
  rim: boolean;
  darkBg: boolean;
  grid: boolean;
  debugNormals: boolean;
  fastMesher: boolean;
  uiHidden: boolean;
  bodyCellScale: number;
}

export type ToggleKey = Exclude<keyof PreviewState, 'uiHidden' | 'bodyCellScale'>;

export interface PreviewUIHandlers {
  onCameraPreset: (preset: CameraPreset) => void;
  onToggle: (key: ToggleKey, value: boolean) => void;
  onBodyCellScale: (scale: number) => void;
  onToggleUI: (hidden: boolean) => void;
}

export interface PreviewUI {
  setHudText: (text: string) => void;
  setToggleState: (key: ToggleKey, value: boolean) => void;
  dispose: () => void;
}

const CAMERA_BUTTONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'front', label: 'Depan' },
  { id: 'side', label: 'Samping' },
  { id: 'threeQuarter', label: '45 derajat' },
  { id: 'back', label: 'Belakang' },
  { id: 'top', label: 'Atas' },
  { id: 'fullBody', label: 'Seluruh tubuh' },
];

const BODY_SCALES = [1, 1.25, 1.5, 2] as const;

const TOGGLE_BUTTONS: Array<{
  key: ToggleKey;
  label: string;
}> = [
  { key: 'bakedModel', label: 'Model bake' },
  { key: 'objModel', label: 'Model OBJ' },
  { key: 'componentColors', label: 'Warna per komponen' },
  { key: 'outline', label: 'Outline' },
  { key: 'rim', label: 'Rim light' },
  { key: 'darkBg', label: 'Latar gelap' },
  { key: 'grid', label: 'Grid' },
  { key: 'debugNormals', label: 'Debug normal' },
  { key: 'legacySdf', label: 'Mode SDF lama' },
];

const LEGACY_TOGGLE_BUTTONS: Array<{
  key: ToggleKey;
  label: string;
}> = [
  { key: 'body', label: 'Tubuh' },
  { key: 'hair', label: 'Rambut sementara' },
  { key: 'collar', label: 'Kolar sementara' },
  { key: 'faceMap', label: 'Tekstur wajah' },
  { key: 'hairMask', label: 'Kulit kepala rambut' },
  { key: 'autoBlink', label: 'Kedip otomatis' },
  { key: 'fastMesher', label: 'Mesher cepat' },
];

function applyBtnStyle(btn: HTMLButtonElement, active: boolean): void {
  btn.style.cssText = [
    'padding:4px 8px',
    'border-radius:4px',
    'border:1px solid ' + (active ? '#d88b7e' : '#4a525c'),
    'background:' + (active ? '#7e2f28' : '#1f2328'),
    'color:' + (active ? '#fff4f0' : '#d5dbe3'),
    'font:11px/1.3 monospace',
    'cursor:pointer',
    'text-align:left',
  ].join(';');
}

export function createPreviewUI(
  handlers: PreviewUIHandlers,
  initial: PreviewState
): PreviewUI {
  const state: PreviewState = { ...initial };

  const hud = document.createElement('pre');
  hud.style.cssText = [
    'position:fixed',
    'left:12px',
    'top:12px',
    'margin:0',
    'padding:8px 10px',
    'background:rgba(16,20,23,0.78)',
    'border:1px solid rgba(255,255,255,0.1)',
    'border-radius:4px',
    'color:#dbe2ea',
    'font:11px/1.45 monospace',
    'pointer-events:none',
    'white-space:pre',
    'z-index:10',
  ].join(';');
  document.body.appendChild(hud);

  const panel = document.createElement('div');
  panel.style.cssText = [
    'position:fixed',
    'left:12px',
    'bottom:12px',
    'width:190px',
    'max-height:calc(100vh - 150px)',
    'overflow-y:auto',
    'padding:8px',
    'background:rgba(16,20,23,0.82)',
    'border:1px solid rgba(255,255,255,0.12)',
    'border-radius:4px',
    'display:flex',
    'flex-direction:column',
    'gap:4px',
    'z-index:10',
  ].join(';');
  document.body.appendChild(panel);

  const makeHeader = (text: string): HTMLDivElement => {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = 'color:#9aa4b0;font:10px/1.2 monospace;margin-top:4px;text-transform:uppercase';
    return el;
  };

  panel.appendChild(makeHeader('Kamera'));
  const camWrap = document.createElement('div');
  camWrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px';
  for (const item of CAMERA_BUTTONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = item.label;
    applyBtnStyle(btn, false);
    btn.addEventListener('click', () => handlers.onCameraPreset(item.id));
    camWrap.appendChild(btn);
  }
  panel.appendChild(camWrap);

  panel.appendChild(makeHeader('Tampilan'));
  const toggleRefreshers = new Map<ToggleKey, () => void>();
  const legacyBtns: HTMLButtonElement[] = [];

  const syncLegacyEnabled = (): void => {
    const enabled = state.legacySdf;
    for (const btn of legacyBtns) {
      btn.disabled = !enabled;
      btn.style.opacity = enabled ? '1' : '0.42';
      btn.style.cursor = enabled ? 'pointer' : 'not-allowed';
    }
  };

  const addToggleButton = (
    item: { key: ToggleKey; label: string },
    container: HTMLElement,
    legacyChild: boolean
  ): void => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const refresh = () => {
      const on = state[item.key];
      btn.textContent = `${item.label}: ${on ? 'ON' : 'OFF'}`;
      applyBtnStyle(btn, on);
      if (legacyChild) {
        btn.disabled = !state.legacySdf;
        btn.style.opacity = state.legacySdf ? '1' : '0.42';
        btn.style.cursor = state.legacySdf ? 'pointer' : 'not-allowed';
      }
    };
    refresh();
    btn.addEventListener('click', () => {
      if (legacyChild && !state.legacySdf) return;
      state[item.key] = !state[item.key];
      refresh();
      if (item.key === 'legacySdf') syncLegacyEnabled();
      handlers.onToggle(item.key, state[item.key]);
    });
    toggleRefreshers.set(item.key, refresh);
    if (legacyChild) legacyBtns.push(btn);
    container.appendChild(btn);
  };

  for (const item of TOGGLE_BUTTONS) addToggleButton(item, panel, false);

  const legacyWrap = document.createElement('div');
  legacyWrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;padding-left:6px;border-left:2px solid rgba(255,255,255,0.12)';
  legacyWrap.appendChild(makeHeader('Skala sel tubuh'));
  const scaleWrap = document.createElement('div');
  scaleWrap.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:3px';
  const scaleBtns = new Map<number, HTMLButtonElement>();
  const refreshScales = () => {
    for (const [sc, btn] of scaleBtns) {
      applyBtnStyle(btn, state.bodyCellScale === sc);
      btn.style.textAlign = 'center';
      btn.disabled = !state.legacySdf;
      btn.style.opacity = state.legacySdf ? '1' : '0.42';
      btn.style.cursor = state.legacySdf ? 'pointer' : 'not-allowed';
    }
  };
  for (const sc of BODY_SCALES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = String(sc);
    btn.addEventListener('click', () => {
      if (!state.legacySdf || state.bodyCellScale === sc) return;
      state.bodyCellScale = sc;
      refreshScales();
      handlers.onBodyCellScale(sc);
    });
    scaleBtns.set(sc, btn);
    legacyBtns.push(btn);
    scaleWrap.appendChild(btn);
  }
  refreshScales();
  legacyWrap.appendChild(scaleWrap);
  for (const item of LEGACY_TOGGLE_BUTTONS) addToggleButton(item, legacyWrap, true);
  panel.appendChild(legacyWrap);
  syncLegacyEnabled();

  const hideBtn = document.createElement('button');
  hideBtn.type = 'button';
  hideBtn.textContent = 'Sembunyikan UI (H)';
  applyBtnStyle(hideBtn, false);
  hideBtn.style.marginTop = '6px';
  panel.appendChild(hideBtn);

  const showBtn = document.createElement('button');
  showBtn.type = 'button';
  showBtn.textContent = 'UI (H)';
  showBtn.style.cssText = [
    'position:fixed',
    'right:12px',
    'top:12px',
    'padding:3px 7px',
    'background:rgba(16,20,23,0.45)',
    'border:1px solid rgba(255,255,255,0.12)',
    'border-radius:4px',
    'color:rgba(219,226,234,0.65)',
    'font:10px/1.2 monospace',
    'cursor:pointer',
    'display:none',
    'z-index:10',
  ].join(';');
  document.body.appendChild(showBtn);

  const setUIHidden = (hidden: boolean): void => {
    state.uiHidden = hidden;
    panel.style.display = hidden ? 'none' : 'flex';
    hud.style.display = hidden ? 'none' : 'block';
    showBtn.style.display = hidden ? 'block' : 'none';
    handlers.onToggleUI(hidden);
  };

  hideBtn.addEventListener('click', () => setUIHidden(true));
  showBtn.addEventListener('click', () => setUIHidden(false));

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'h' || e.key === 'H') {
      setUIHidden(!state.uiHidden);
    }
  };
  window.addEventListener('keydown', onKeyDown);

  return {
    setHudText: (text: string) => {
      hud.textContent = text;
    },
    setToggleState: (key: ToggleKey, value: boolean) => {
      state[key] = value;
      toggleRefreshers.get(key)?.();
      if (key === 'legacySdf') syncLegacyEnabled();
    },
    dispose: () => {
      window.removeEventListener('keydown', onKeyDown);
      hud.remove();
      panel.remove();
      showBtn.remove();
    },
  };
}
