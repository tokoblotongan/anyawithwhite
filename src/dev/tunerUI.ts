import type { ParamEntry, ParamTuner } from './paramTuner';

export interface TunerUI {
  setHidden: (hidden: boolean) => void;
  dispose: () => void;
}

function btnCss(accent = false): string {
  return [
    'padding:4px 6px',
    'border-radius:4px',
    'border:1px solid ' + (accent ? '#d88b7e' : '#4a525c'),
    'background:' + (accent ? '#7e2f28' : '#1f2328'),
    'color:' + (accent ? '#fff4f0' : '#d5dbe3'),
    'font:10px/1.3 monospace',
    'cursor:pointer',
  ].join(';');
}

export function createTunerUI(tuner: ParamTuner): TunerUI {
  const panel = document.createElement('div');
  panel.style.cssText = [
    'position:fixed',
    'right:12px',
    'top:12px',
    'width:312px',
    'max-height:calc(100vh - 24px)',
    'overflow-y:auto',
    'padding:8px',
    'background:rgba(16,20,23,0.88)',
    'border:1px solid rgba(255,255,255,0.14)',
    'border-radius:4px',
    'color:#dbe2ea',
    'font:11px/1.35 monospace',
    'display:flex',
    'flex-direction:column',
    'gap:6px',
    'z-index:10',
    'box-sizing:border-box',
  ].join(';');
  document.body.appendChild(panel);

  const title = document.createElement('div');
  title.textContent = 'PARAMETER';
  title.style.cssText = 'color:#9aa4b0;font:10px/1.2 monospace;letter-spacing:0.06em';
  panel.appendChild(title);

  const actions = document.createElement('div');
  actions.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:4px';
  panel.appendChild(actions);

  const copyBox = document.createElement('div');
  copyBox.style.cssText = 'display:none;flex-direction:column;gap:4px';
  const copyArea = document.createElement('textarea');
  copyArea.rows = 6;
  copyArea.readOnly = true;
  copyArea.style.cssText =
    'width:100%;box-sizing:border-box;background:#101417;color:#dbe2ea;border:1px solid #4a525c;font:10px/1.3 monospace;padding:4px';
  const closeCopyBtn = document.createElement('button');
  closeCopyBtn.type = 'button';
  closeCopyBtn.textContent = 'Tutup JSON';
  closeCopyBtn.style.cssText = btnCss(false);
  closeCopyBtn.addEventListener('click', () => {
    copyBox.style.display = 'none';
  });
  copyBox.appendChild(copyArea);
  copyBox.appendChild(closeCopyBtn);
  panel.appendChild(copyBox);

  const entryRefreshers: Array<() => void> = [];
  const refreshAll = (): void => {
    for (const fn of entryRefreshers) fn();
  };

  const makeActionBtn = (label: string, onClick: () => void, accent = false): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = btnCss(accent);
    b.addEventListener('click', onClick);
    actions.appendChild(b);
    return b;
  };

  const copyBtn = makeActionBtn('Salin nilai berubah', () => {
    const json = JSON.stringify(tuner.getChangedJson(), null, 2);
    const showManual = () => {
      copyArea.value = json;
      copyBox.style.display = 'flex';
      copyArea.focus();
      copyArea.select();
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(json).then(
        () => {
          copyBtn.textContent = 'Tersalin!';
          window.setTimeout(() => {
            copyBtn.textContent = 'Salin nilai berubah';
          }, 1200);
        },
        showManual
      );
    } else {
      showManual();
    }
  }, true);

  makeActionBtn('Reset semua', () => {
    tuner.resetAll();
    refreshAll();
  });

  makeActionBtn('Kunci semua yang berubah', () => {
    tuner.lockAllChanged();
    refreshAll();
  });

  const clearBtn = makeActionBtn('Hapus simpanan lokal', () => {
    tuner.clearStorage();
    clearBtn.textContent = 'Terhapus!';
    window.setTimeout(() => {
      clearBtn.textContent = 'Hapus simpanan lokal';
    }, 1200);
  });

  const renderEntry = (entry: ParamEntry, container: HTMLElement): void => {
    const card = document.createElement('div');
    card.style.cssText = 'border-top:1px solid rgba(255,255,255,0.08);padding-top:4px;display:flex;flex-direction:column;gap:3px';

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:4px';

    const lbl = document.createElement('span');
    lbl.textContent = entry.label;
    lbl.title = `${entry.source}.${entry.sourceKey}`;
    lbl.style.cssText = 'font-size:10px;color:#e5ebf1;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';

    const lockLabel = document.createElement('label');
    lockLabel.style.cssText = 'display:flex;align-items:center;gap:2px;font-size:10px;color:#9aa4b0;cursor:pointer';
    const lockCb = document.createElement('input');
    lockCb.type = 'checkbox';
    lockCb.checked = entry.locked;
    lockLabel.appendChild(lockCb);
    lockLabel.appendChild(document.createTextNode('Kunci'));

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.textContent = 'Reset';
    resetBtn.style.cssText = 'padding:1px 5px;border-radius:3px;border:1px solid #4a525c;background:#1f2328;color:#cfd8dc;font:10px monospace;cursor:pointer';

    head.appendChild(lbl);
    head.appendChild(lockLabel);
    head.appendChild(resetBtn);
    card.appendChild(head);

    const slotControls: Array<{ range: HTMLInputElement; num: HTMLInputElement; sync: () => void }> = [];

    for (const slot of entry.slots) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:4px';

      if (slot.axisLabel) {
        const ax = document.createElement('span');
        ax.textContent = slot.axisLabel;
        ax.style.cssText = 'width:38px;font-size:10px;color:#9aa4b0;flex-shrink:0';
        row.appendChild(ax);
      }

      const range = document.createElement('input');
      range.type = 'range';
      range.min = String(slot.min);
      range.max = String(slot.max);
      range.step = String(slot.step);
      range.value = String(slot.get());
      range.style.cssText = 'flex:1;min-width:0;cursor:pointer';

      const num = document.createElement('input');
      num.type = 'number';
      num.step = String(slot.step);
      num.value = String(Number(slot.get().toFixed(5)));
      num.style.cssText =
        'width:66px;background:#101417;color:#dbe2ea;border:1px solid #4a525c;border-radius:3px;font:10px monospace;padding:1px 3px';

      const syncSlot = (): void => {
        const v = slot.get();
        if (v < Number(range.min)) range.min = String(v);
        if (v > Number(range.max)) range.max = String(v);
        range.value = String(v);
        num.value = String(Number(v.toFixed(5)));
        range.disabled = entry.locked;
        num.disabled = entry.locked;
      };

      range.addEventListener('input', () => {
        const v = parseFloat(range.value);
        num.value = String(Number(v.toFixed(5)));
        tuner.setSlotValue(slot.id, v, 'input');
      });
      range.addEventListener('change', () => {
        const v = parseFloat(range.value);
        tuner.setSlotValue(slot.id, v, 'change');
        syncSlot();
      });
      num.addEventListener('change', () => {
        const v = parseFloat(num.value);
        if (Number.isFinite(v)) {
          tuner.setSlotValue(slot.id, v, 'change');
        }
        syncSlot();
      });

      slotControls.push({ range, num, sync: syncSlot });
      row.appendChild(range);
      row.appendChild(num);
      card.appendChild(row);
    }

    const syncEntry = (): void => {
      lockCb.checked = entry.locked;
      lbl.style.color = tuner.hasEntryChanged(entry) ? '#f0b6a8' : '#e5ebf1';
      for (const sc of slotControls) sc.sync();
    };

    lockCb.addEventListener('change', () => {
      tuner.setLocked(entry.id, lockCb.checked);
      syncEntry();
    });
    resetBtn.addEventListener('click', () => {
      tuner.resetEntry(entry.id);
      syncEntry();
    });

    syncEntry();
    entryRefreshers.push(syncEntry);
    container.appendChild(card);
  };

  for (const grp of tuner.getGroups()) {
    const details = document.createElement('details');
    details.open = grp.name === 'Dagu dan rahang' || grp.name === 'Mata' || grp.name === 'Garis rambut';
    details.style.cssText = 'border:1px solid rgba(255,255,255,0.08);border-radius:4px;padding:4px 6px;background:rgba(255,255,255,0.02)';

    const summary = document.createElement('summary');
    summary.textContent = `${grp.name} (${grp.entries.length})`;
    summary.style.cssText = 'cursor:pointer;font-size:11px;color:#cfd8dc;user-select:none';
    details.appendChild(summary);

    const body = document.createElement('div');
    body.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin-top:4px';
    if (grp.entries.length === 0) {
      const empty = document.createElement('div');
      empty.textContent = '(tidak ada parameter)';
      empty.style.cssText = 'font-size:10px;color:#78828d;font-style:italic';
      body.appendChild(empty);
    } else {
      for (const entry of grp.entries) renderEntry(entry, body);
    }
    details.appendChild(body);
    panel.appendChild(details);
  }

  return {
    setHidden: (hidden: boolean) => {
      panel.style.display = hidden ? 'none' : 'flex';
    },
    dispose: () => {
      panel.remove();
    },
  };
}
