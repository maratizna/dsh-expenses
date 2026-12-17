window.__ModuleLoader__.load({
  id: 'dsh-expenses-analytics',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** Panel id, shared by the sidebar row and the main column. */
    const PANEL_ID = 'expenses';
    const NS = 'dsh-expenses';
    const API = '/dsh-expenses/api/v1';
    const REFRESH_MS = 20000;

    /** Panel styles. Only `--dsw-alias-*` tokens are referenced, so light and dark both follow. */
    const CSS = `
.exp-page { height: 100%; overflow: auto; padding: 24px 28px 48px; box-sizing: border-box;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); }
.exp-tabs { display: flex; gap: 2px; margin-bottom: 16px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.exp-tab { padding: 6px 13px; font: inherit; font-size: 12px; cursor: pointer; border: 0;
  background: none; color: var(--dsw-alias-label-secondary);
  border-bottom: 2px solid transparent; margin-bottom: -1px; border-radius: 6px 6px 0 0; }
.exp-tab:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.exp-tab-on { color: var(--dsw-alias-label-primary); font-weight: 600;
  border-bottom-color: var(--dsw-alias-brand-primary); }
.exp-tabs-sub { border-bottom: 0; margin-bottom: 12px; gap: 4px; }
.exp-tabs-sub .exp-tab { padding: 3px 10px; border-bottom: 0; border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.exp-tabs-sub .exp-tab:hover { background: var(--dsw-alias-bg-layer-1); }
.exp-tabs-sub .exp-tab-on { background: var(--dsw-alias-bg-overlay); font-weight: 600; }
.exp-heat { display: grid; grid-auto-flow: column; grid-template-rows: repeat(7, 11px);
  grid-auto-columns: 11px; justify-content: start; gap: 2px; overflow-x: auto; padding-bottom: 4px; }
.exp-heat-cell { width: 11px; height: 11px; border-radius: 2px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l2); }
.exp-heat-1 { background: var(--dsw-alias-brand-primary); opacity: 0.25; }
.exp-heat-2 { background: var(--dsw-alias-brand-primary); opacity: 0.45; }
.exp-heat-3 { background: var(--dsw-alias-brand-primary); opacity: 0.7; }
.exp-heat-4 { background: var(--dsw-alias-brand-primary); }
.exp-head { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
.exp-title { font-size: 18px; font-weight: 600; letter-spacing: -0.01em; }
.exp-sub { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.exp-actions { margin-left: auto; display: flex; align-items: center; gap: 8px; }
.exp-cards { display: grid; gap: 12px; margin-bottom: 16px;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); }
.exp-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); padding: 12px 14px; }
.exp-card-name { font-size: 12px; color: var(--dsw-alias-label-secondary); margin-bottom: 8px; }
.exp-card-row { display: flex; justify-content: space-between; gap: 10px; font-size: 12px;
  padding: 2px 0; color: var(--dsw-alias-label-secondary); }
.exp-card-row b { font-variant-numeric: tabular-nums; font-weight: 600;
  color: var(--dsw-alias-label-primary); }
.exp-card-cost { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l2);
  display: flex; justify-content: space-between; align-items: baseline; font-size: 12px; }
.exp-card-cost b { font-variant-numeric: tabular-nums; font-size: 15px; font-weight: 600;
  color: var(--dsw-alias-state-success-primary); }
.exp-section { margin-bottom: 18px; }
.exp-section-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; flex-wrap: wrap; }
.exp-section-title { font-size: 14px; font-weight: 600; }
.exp-hint { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.exp-input { width: 92px; box-sizing: border-box; padding: 4px 7px; font: inherit; font-size: 12px;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px;
  font-variant-numeric: tabular-nums; }
.exp-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.exp-btn { padding: 5px 12px; font: inherit; font-size: 12px; cursor: pointer;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px; white-space: nowrap; }
.exp-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-overlay); }
.exp-btn-ghost { background: transparent; color: var(--dsw-alias-label-secondary); }
.exp-btn-ghost:hover:not(:disabled) { color: var(--dsw-alias-state-error-primary); background: transparent;
  border-color: var(--dsw-alias-state-error-primary); }
.exp-btn:disabled { opacity: 0.55; cursor: default; }
.exp-btn-primary { color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary); }
.exp-btn-sm { padding: 2px 8px; font-size: 11px; border-radius: 6px; }
.exp-wrap { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; overflow-x: auto;
  overflow-y: hidden; background: var(--dsw-alias-bg-layer-1); }
.exp-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.exp-table thead th { text-align: left; font-weight: 600; white-space: nowrap;
  padding: 8px 12px; color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-2);
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.exp-table td { padding: 7px 12px; border-bottom: 1px solid var(--dsw-alias-border-l2);
  vertical-align: middle; }
.exp-table tbody tr:last-child td { border-bottom: 0; }
.exp-table tbody tr:hover { background: var(--dsw-alias-bg-layer-2); }
.exp-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.exp-name { min-width: 240px; max-width: 470px; }
.exp-name-title { display: flex; align-items: center; gap: 6px; }
.exp-name-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.exp-name-id { font-size: 11px; color: var(--dsw-alias-label-secondary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.exp-name-folder { font-size: 11px; color: var(--dsw-alias-label-secondary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.exp-folder-row td { padding: 6px 8px; background: var(--dsw-alias-bg-layer-2);
  border-top: 1px solid var(--dsw-alias-border-l1); }
.exp-folder-btn { display: inline-flex; align-items: center; gap: 8px; width: 100%;
  background: none; border: 0; padding: 0; color: inherit; font: inherit; cursor: pointer; text-align: left; }
.exp-folder-name { font-size: 12px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.exp-folder-sum { margin-left: auto; font-size: 12px; font-variant-numeric: tabular-nums; }
.exp-tag { flex: none; padding: 0 6px; font-size: 10px; line-height: 15px; border-radius: 999px;
  color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l1); }
.exp-tag-live { color: var(--dsw-alias-state-success-primary);
  border-color: var(--dsw-alias-state-success-primary); }
.exp-tag-edited { color: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary); }
.exp-models { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
.exp-model-chip { font-size: 10px; padding: 0 5px; line-height: 15px; border-radius: 5px;  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums; white-space: nowrap;
  border: 1px solid var(--dsw-alias-border-l2); }
.exp-chip-sep { opacity: 0.45; }
.exp-model-chip-acc { margin-left: 4px; border-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-brand-primary); }
.exp-model-col .exp-model-chip-acc { max-width: 104px; vertical-align: middle; }
.exp-chip-cost { color: var(--dsw-alias-state-success-primary); }
.exp-dock { display: inline-flex; align-items: center; gap: 4px; font: inherit; font-size: 11px;
  color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums;
  border: 0; background: transparent; padding: 0; cursor: pointer; line-height: 1.2; }
.exp-dock:hover { color: var(--dsw-alias-label-primary); }
.exp-dock:hover b { text-decoration: underline; }
.exp-dock b { font-weight: 600; color: var(--dsw-alias-label-primary); }
.exp-dock-extra { opacity: 0.8; white-space: nowrap; }
.exp-turn-cost { display: inline-flex; align-items: baseline; gap: 4px; font: inherit; font-size: 11px;
  color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; background: transparent;
  padding: 1px 8px; cursor: pointer; line-height: 1.5;
  width: fit-content; max-width: 100%; align-self: flex-start; justify-self: start; }
.exp-turn-cost:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.exp-turn-cost b { font-weight: 600; color: var(--dsw-alias-label-primary); }
.exp-token-switch { font: inherit; font-size: inherit; font-variant-numeric: tabular-nums;
  border: 0; background: transparent; padding: 0; cursor: pointer; color: inherit;
  text-decoration: underline dotted; text-underline-offset: 2px; }
.exp-token-switch:hover { color: var(--dsw-alias-brand-primary); }
.exp-switch { display: inline-flex; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 7px; overflow: hidden; }
.exp-switch button { padding: 4px 9px; font: inherit; font-size: 12px; cursor: pointer;
  border: 0; background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); line-height: 1; }
.exp-switch button + button { border-left: 1px solid var(--dsw-alias-border-l1); }
.exp-switch .exp-switch-on { background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-bg-base); font-weight: 600; }
.exp-switch .exp-switch-off:hover { color: var(--dsw-alias-label-primary); }
.exp-cost { color: var(--dsw-alias-label-primary); font-weight: 600; }
.exp-cost-pair { display: inline-flex; flex-direction: column; align-items: flex-end; gap: 1px; }
.exp-cost-list { font-size: 11px; font-weight: 400; color: var(--dsw-alias-label-secondary);
  text-decoration: line-through; text-decoration-color: var(--dsw-alias-border-l2); }
.exp-muted { color: var(--dsw-alias-label-secondary); white-space: nowrap; font-size: 11px; }
.exp-model-name { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px;
  word-break: break-all; }
.exp-source { font-size: 10px; color: var(--dsw-alias-label-secondary); display: block; }
.exp-empty { padding: 26px; text-align: center; font-size: 12px;
  color: var(--dsw-alias-label-secondary); }
.exp-error { padding: 10px 14px; margin-bottom: 14px; border-radius: 10px; font-size: 12px;
  border: 1px solid var(--dsw-alias-state-error-primary);
  color: var(--dsw-alias-state-error-primary); }
.exp-note { padding: 8px 12px; margin-bottom: 14px; border-radius: 10px; font-size: 11px;
  border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-1); }
.exp-fx { display: flex; align-items: center; gap: 8px; font-size: 12px;
  color: var(--dsw-alias-label-secondary); }
.exp-toggle { display: inline-flex; align-items: center; gap: 5px; cursor: pointer;
  padding: 0; font: inherit; font-size: 11px; text-align: left; border: 0; background: none;
  color: var(--dsw-alias-label-secondary); }
.exp-toggle:hover { color: var(--dsw-alias-label-primary); }
.exp-chevron { width: 9px; flex: none; font-size: 9px; }
.exp-sub-cost { font-variant-numeric: tabular-nums; color: var(--dsw-alias-state-success-primary); }
.exp-child .exp-name { padding-left: 30px; }
.exp-child-rail { color: var(--dsw-alias-border-l2); margin-right: 6px; }
.exp-sort { display: inline-flex; align-items: center; gap: 3px; padding: 0; font: inherit;
  cursor: pointer; color: inherit; background: none; border: 0; }
.exp-sort:hover { color: var(--dsw-alias-label-primary); }
.exp-sort-on { color: var(--dsw-alias-brand-primary); }
.exp-sort-arrow { font-size: 9px; line-height: 1; }
.exp-model-col { font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap;
  max-width: 132px; overflow: hidden; text-overflow: ellipsis; }
.exp-model-col span { display: inline-block; max-width: 132px; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; vertical-align: bottom; }
.exp-chat-title { font-weight: 600; }
.exp-date-edit { display: flex; flex-direction: column; gap: 4px; }
.exp-date-field { display: flex; align-items: center; gap: 5px; }
.exp-date-label { font-size: 11px; color: var(--dsw-alias-label-secondary); width: 42px; }
.exp-date-input { width: 168px; box-sizing: border-box; padding: 3px 6px; font: inherit;
  font-size: 11px; color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; }
.exp-date-actions { display: flex; gap: 4px; margin-top: 2px; }
.exp-sort-pair { display: flex; flex-direction: column; gap: 1px; }
.exp-sort { font-size: 11px; }
.exp-name-link { display: inline; padding: 0; border: 0; background: none; font: inherit;
  color: inherit; text-align: left; cursor: pointer; min-width: 0; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.exp-name-link:hover { color: var(--dsw-alias-brand-primary);
  text-decoration: underline; text-decoration-style: dotted; }
.exp-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px; margin-bottom: 14px; }
.exp-kpi { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); padding: 10px 12px; }
.exp-kpi-label { font-size: 11px; color: var(--dsw-alias-label-secondary); margin-bottom: 4px; }
.exp-kpi-value { font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
.exp-kpi-sub { font-size: 10px; color: var(--dsw-alias-label-secondary); margin-top: 3px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.exp-kpi-max .exp-kpi-value { color: var(--dsw-alias-state-error-primary); }
.exp-kpi-min .exp-kpi-value { color: var(--dsw-alias-state-success-primary); }
.exp-stats-grid { display: grid; grid-template-columns: minmax(400px, 520px) 1fr;
  gap: 16px; align-items: start; }
@media (max-width: 1000px) { .exp-stats-grid { grid-template-columns: 1fr; } }
.exp-stats-col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.exp-subhead { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; }
.exp-subtitle-sm { font-size: 12px; font-weight: 600; }
.exp-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.exp-chip-btn { padding: 2px 8px; font: inherit; font-size: 11px; cursor: pointer;
  border-radius: 6px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.exp-chip-btn:hover { color: var(--dsw-alias-label-primary); }
.exp-chip-on { color: var(--dsw-alias-bg-base); background: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary); }
.exp-rows { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  overflow: hidden; background: var(--dsw-alias-bg-layer-1); }
.exp-row { display: flex; align-items: center; gap: 8px; padding: 7px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l2); font-size: 12px; }
.exp-row:last-child { border-bottom: 0; }
.exp-row-click { cursor: pointer; }
.exp-row-click:hover { background: var(--dsw-alias-bg-layer-2); }
.exp-row-on { background: var(--dsw-alias-bg-layer-2);
  box-shadow: inset 2px 0 0 var(--dsw-alias-brand-primary); }
.exp-row-name { flex: 1 1 auto; min-width: 0; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.exp-row-num { flex: none; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary); }
.exp-row-cost { flex: none; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-primary); font-weight: 600; }
.exp-group { border-bottom: 1px solid var(--dsw-alias-border-l2); }
.exp-group:last-child { border-bottom: 0; }
.exp-group-kids { background: var(--dsw-alias-bg-base); }
.exp-bars { display: flex; align-items: flex-end; gap: 1px; height: 96px;
  padding: 6px 0 0; margin-bottom: 4px; }
.exp-bar-slot { flex: 1 1 0; min-width: 2px; height: 100%; display: flex; align-items: flex-end; }
.exp-bar { width: 100%; background: var(--dsw-alias-brand-primary); border-radius: 2px 2px 0 0;
  min-height: 1px; opacity: 0.85; }
.exp-bar-picked { background: var(--dsw-alias-state-error-primary); }
.exp-bar:hover { opacity: 1; }
.exp-axis { display: flex; justify-content: space-between; font-size: 11px;
  color: var(--dsw-alias-label-secondary); }
.exp-mix-block { margin: 10px 0 14px; }
.exp-mix { display: flex; width: 100%; height: 12px; border-radius: 999px; overflow: hidden;
  background: var(--dsw-alias-bg-layer-2); }
.exp-mix-part { height: 100%; min-width: 1px; }
.exp-mix-part:hover { filter: brightness(1.12); }
.exp-legend { display: flex; flex-direction: column; gap: 1px; margin-top: 6px; }
.exp-legend-row { display: grid; grid-template-columns: 8px 1fr 62px 46px 74px;
  align-items: center; gap: 8px; padding: 2px 0; font-size: 11px; }
.exp-legend-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--dsw-alias-label-primary); }
.exp-dot { width: 8px; height: 8px; border-radius: 2px; }
.exp-mix-system { background: hsl(215 12% 76%); }
.exp-mix-tools { background: hsl(215 10% 64%); }
.exp-mix-user { background: hsl(215 55% 68%); }
.exp-mix-inject { background: hsl(215 38% 58%); }
.exp-mix-skill { background: hsl(265 45% 66%); }
.exp-mix-assistant { background: hsl(215 22% 48%); }
.exp-mix-results { background: hsl(215 8% 40%); }
.exp-mix-reasoning { background: var(--dsw-alias-brand-primary); }
.exp-mix-answer { background: var(--dsw-alias-state-success-primary); }
.exp-note-tight { padding: 0; margin: 6px 0 0; }
.exp-badge { padding: 0 6px; font-size: 10px; line-height: 15px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); }
.exp-badge-warn { color: var(--dsw-alias-state-error-primary);
  border-color: var(--dsw-alias-state-error-primary); }
.exp-badge-ok { color: var(--dsw-alias-state-success-primary);
  border-color: var(--dsw-alias-state-success-primary); }
.exp-badge-inline { margin-left: 6px; }
.exp-warn { display: flex; gap: 8px; padding: 6px 10px; font-size: 11px;
  border-bottom: 1px solid var(--dsw-alias-border-l2); }
.exp-warn:last-child { border-bottom: 0; }
.exp-warn-3 { color: var(--dsw-alias-state-error-primary); }
.exp-warn-2 { color: var(--dsw-alias-brand-primary); }
.exp-warn-1 { color: var(--dsw-alias-label-secondary); }
.exp-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 10px 14px; }
.exp-field { display: flex; flex-direction: column; gap: 3px; }
.exp-field label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.exp-field .exp-input { width: 100%; }
.exp-checks { display: flex; flex-wrap: wrap; gap: 6px 16px; }
.exp-check { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.exp-check input { margin: 0; }
.exp-bar-line { height: 8px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2);
  overflow: hidden; margin-top: 6px; }
.exp-bar-fill { height: 100%; background: var(--dsw-alias-brand-primary); }
.exp-bar-fill.amber { background: var(--dsw-alias-brand-primary); }
.exp-bar-fill.warn { background: var(--dsw-alias-state-error-primary); }
.exp-pre { margin: 0; padding: 8px 10px; max-height: 280px; overflow: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px;
  line-height: 1.45; white-space: pre; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px; background: var(--dsw-alias-bg-layer-2); }
.exp-journal { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px;
  line-height: 1.5; color: var(--dsw-alias-label-secondary); white-space: pre-wrap;
  word-break: break-all; }
.exp-table-compact { table-layout: fixed; }
.exp-table-compact th:nth-child(1), .exp-table-compact td:nth-child(1) { width: 96px; }
.exp-table-compact th:nth-child(3), .exp-table-compact td:nth-child(3) { width: 92px; }
.exp-table-compact td { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.exp-rate-groups { display: flex; flex-direction: column; gap: 4px; }
.exp-rate-group { border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; overflow: hidden; }
.exp-rate-head { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 10px; background: none; border: 0; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
.exp-rate-head:hover { background: var(--dsw-alias-bg-layer-2); }
.exp-rate-head-on { background: var(--dsw-alias-bg-layer-2); }
.exp-caret { width: 12px; color: var(--dsw-alias-label-secondary); }
.exp-rate-name { font-weight: 600; }
.exp-rate-sum { margin-left: auto; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary); }
.exp-rate-table { table-layout: fixed; }
.exp-rate-table th:nth-child(1), .exp-rate-table td:nth-child(1) { width: auto; }
.exp-rate-table th:nth-child(2), .exp-rate-table td:nth-child(2) { width: 130px; }
.exp-rate-table th:nth-child(3), .exp-rate-table td:nth-child(3),
.exp-rate-table th:nth-child(4), .exp-rate-table td:nth-child(4),
.exp-rate-table th:nth-child(5), .exp-rate-table td:nth-child(5) { width: 84px; }
.exp-rate-table th:nth-child(6), .exp-rate-table td:nth-child(6) { width: 34px; }
.exp-rate-table td { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.exp-figures { margin: 4px 0 6px; font-size: 12px; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-state-error-primary); font-weight: 600; }
.exp-settings-section { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); padding: 12px 14px; margin-bottom: 14px; }
.exp-acc-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); padding: 10px 12px; margin-bottom: 10px; }
.exp-acc-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.exp-acc-name { font-weight: 600; font-size: 13px; }
.exp-acc-line { margin-top: 4px; font-size: 11px; color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums; }
.exp-acc-line b { color: var(--dsw-alias-label-primary); font-weight: 600; }
.exp-acc-over { color: var(--dsw-alias-state-error-primary); }
.exp-acc-row { display: grid; grid-template-columns: 132px 1fr 70px 96px 96px 76px 24px;
  gap: 6px; align-items: center; margin-top: 6px; }
.exp-acc-row .exp-input { width: 100%; min-width: 0; }
.exp-acc-row-limit { grid-template-columns: 96px 132px 1fr 24px; }
.exp-acc-row-rate { grid-template-columns: 1fr 84px 84px 24px; }
.exp-acc-table { width: 100%; margin-top: 8px; }
.exp-acc-table th:nth-child(1), .exp-acc-table td:nth-child(1) { width: auto; }
.exp-acc-table th:nth-child(2), .exp-acc-table td:nth-child(2),
.exp-acc-table th:nth-child(3), .exp-acc-table td:nth-child(3) { width: 84px; }
.exp-acc-table th:nth-child(4), .exp-acc-table td:nth-child(4) { width: 92px; }
.exp-fold-btn { display: inline-flex; align-items: center; justify-content: center;
  width: 18px; height: 18px; padding: 0; border: 0; border-radius: 4px; background: none;
  color: var(--dsw-alias-label-secondary); cursor: pointer; flex: none; }
.exp-fold-btn:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.exp-acc-toggle { width: 100%; padding: 0; border: 0; background: none; font: inherit;
  color: inherit; text-align: left; cursor: pointer; }
.exp-acc-toggle:hover .exp-acc-name { color: var(--dsw-alias-brand-primary); }
.exp-go-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); padding: 10px 12px; margin-top: 12px; }
.exp-go-head { display: flex; align-items: center; gap: 6px; }
.exp-go-title { font-weight: 600; font-size: 13px; }
.exp-go-grid { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; margin-top: 10px; }
.exp-go-big { min-width: 132px; }
.exp-go-pct { font-size: 30px; font-weight: 650; line-height: 1.1; font-variant-numeric: tabular-nums; }
.exp-go-caption { color: var(--dsw-alias-label-secondary); font-size: 11px; margin-top: 2px; }
.exp-go-chart { flex: 1 1 340px; min-width: 260px; }
.exp-go-chart svg { display: block; width: 100%; height: auto; overflow: visible; }
.exp-go-axis { fill: var(--dsw-alias-label-secondary); font-size: 10px; }
.exp-go-use { fill: none; stroke: var(--dsw-alias-state-success-primary); stroke-width: 2; }
.exp-go-forecast { fill: none; stroke: #d29922; stroke-width: 1.8; stroke-dasharray: 4 3; }
.exp-go-limit { stroke: var(--dsw-alias-label-secondary); stroke-width: 1; stroke-dasharray: 3 3; opacity: .65; }
.exp-go-dot { fill: var(--dsw-alias-state-success-primary); }
.exp-go-minis { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; align-items: stretch; }
.exp-go-tile { flex: 1 1 120px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
  background: var(--dsw-alias-bg-base); padding: 7px 9px; }
.exp-go-tile-small { flex: 0 1 150px; }
.exp-go-tile-top { display: flex; align-items: baseline; gap: 6px; }
.exp-go-tile-label { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.exp-go-tile-value { font-weight: 600; font-size: 14px; font-variant-numeric: tabular-nums; margin-left: auto; }
.exp-go-tile-sub { color: var(--dsw-alias-label-secondary); font-size: 10px; margin-top: 2px; }
.exp-go-pace { color: #d29922; font-weight: 600; }
.exp-go-foot { color: var(--dsw-alias-label-secondary); font-size: 11px; margin-top: 6px; }
.exp-row.exp-model-row { display: grid; grid-template-columns: 12px minmax(0, 1fr) 46px 38px 40px 66px 70px;
  gap: 4px; align-items: center; }
.exp-row.exp-model-row > span:not(.exp-row-name):not(.exp-chevron) { text-align: right; }
.exp-row.exp-row-head { background: var(--dsw-alias-bg-layer-2); font-size: 10px; cursor: default; }
.exp-row-head .exp-row-num, .exp-row-head .exp-row-cost { font-weight: 400; font-size: 10px;
  color: var(--dsw-alias-label-secondary); }
`;

    const LOCALE_RU = {
      nav: 'Расходы и аналитика',
      tabUsage: 'Расходы',
      applyAll: 'Применить',
      applySection: 'Применить',
      revert: 'Отменить',
      revertHint: 'Вернуть последние сохранённые значения',
      resetDefaults: 'Сброс всех настроек',
      defaultsHint: 'Вернуть значения по умолчанию для всех разделов, включая лимиты вывода; применить — кнопкой «Применить»',
      disableAll: 'Отключить',
      enableAll: 'Включить',
      toggleHint: 'Отключает все правила настроек: предупреждения и патч не действуют. Отслеживание и журнал продолжают работать.',
      disabledBanner: 'Настройки отключены: правила и предупреждения не действуют, патч не генерируется. Отслеживание и журнал работают.',
      effectLegend: 'Что действует: журнал — пишет локальные файлы; бюджеты и кэш — только предупреждения, ничего не блокируют; лимиты вывода — только через патч провайдера, который применяется вручную и действует на все сессии.',
      defaultsFilled: 'Подставлены значения по умолчанию — нажмите «Применить»',
      heatTitle: 'Активность по дням',
      heatHint: '26 недель, цвет — стоимость дня',
      allSessionsHistory: 'История всех сессий',
      grainDay: 'День',
      grainWeek: 'Неделя',
      grainMonth: 'Месяц',
      promptTitle: 'Промпт настроек',
      promptHint: 'Готовый текст с текущими значениями — вставляется в любой чат.',
      promptGenerate: 'Сгенерировать промпт',
      promptEmpty: 'Нажмите «Сгенерировать промпт»',
      economyPromptTitle: 'Промпт «экономный режим»',
      economyPromptHint: 'Текст ниже — то, что уходит в PROMPT.md; скопируйте и вставьте в чат.',
      patchPromptTitle: 'Промпт для патча',
      patchPromptHint: 'Запрос, который попросит агента применить патч в текущем чате.',
      patchPromptGenerate: 'Сгенерировать промпт патча',
      patchPromptEmpty: 'Сначала сгенерируйте патч выше, затем промпт.',
      patchScope: 'Патч провайдера действует на весь профиль, не на один чат: отдельного лимита на чат в DSH нет.',
      promptIntro: 'Экономный режим DSH. Действуют мои настройки расхода и кэша:',
      promptRules: 'Правила: не блокируй запросы к модели; бюджеты — предупреждения; maxTokens применяется только патчем провайдера; PROMPT.md читается по требованию.',
      hintBudget: 'Порог — при каком проценте лимита появляется предупреждение. Ничего не блокируется.',
      hintOutput: 'Это рекомендация: в провайдер уходит только значение «агент» через сгенерированный патч. «Извлечение» и «код» — только подпись для журнала, ни на что не влияют.',
      hintHitRate: 'Если доля входа из кэша ниже порога — появляется предупреждение по сессии.',
      hintStreak: 'Столько больших запросов подряд без кэша = «префикс изменился» (системный промпт или инструменты сломали префикс).',
      hintTtl: 'Пауза больше этого — нулевой кэш объясняется истечением, а не поломкой префикса; отдельное предупреждение.',
      hintMinInput: 'Запросы меньше этого числа токенов не участвуют в проверках: крошечный промпт кэш не заполняет.',
      allSessions: 'Все сессии',
      pickedSession: 'Выбранная сессия',
      shareOfSpend: 'Доля в расходах',
      title: 'Расходы',
      subtitle: 'Токены, запросы к модели и вызовы инструментов по всем сессиям.',
      today: 'Сегодня',
      allTime: 'За всё время',
      inputTokens: 'Вход',
      outputTokens: 'Выход',
      cacheHit: 'из кэша',
      modelRequests: 'Запросы',
      toolCalls: 'Инструменты',
      cost: 'Стоимость',
      session: 'Сессия',
      date: 'Создана',
      lastActivity: 'Активность',
      priceHit: 'Кэш, ₽/1M',
      priceMiss: 'Вход, ₽/1M',
      priceOut: 'Выход, ₽/1M',
      autoLine: 'авто',
      daysShort: 'дн.',
      save: 'Сохранить',
      saved: 'Сохранено',
      saving: 'Сохранение…',
      refresh: 'Обновить',
      refreshPrices: 'Подтянуть цены',
      refreshing: 'Загрузка цен…',
      loading: 'Загрузка…',
      empty: 'Сессий пока нет.',
      error: 'Не удалось получить данные',
      approx: 'примерно',
      dockChat: 'этот чат',
      dockAgents: 'субагенты',
      dockTotal: 'всего',
      dockOpen: 'Открыть расходы и аналитику по этому чату',
      subagent: 'субагент',
      subagents: 'субагентов',
      subagentOne: 'субагент',
      subagentFew: 'субагента',
      subagentMany: 'субагентов',
      live: 'активна',
      noPrice: 'нет ставки',
      tariffTitle: 'Ставки по моделям',
      tariffHint: 'Цена берётся за день операции: у DeepSeek пиковые и непиковые часы, у ApiMira — фактический биллинг. Своя ставка главнее.',
      model: 'Модель',
      source: 'Источник',
      fx: 'Курс USD',
      fxHint: 'ЦБ РФ, свой курс на каждый день.',
      addModel: 'Добавить модель',
      modelPlaceholder: 'например, deepseek-v4-pro',
      remove: 'Удалить',
      fallback: 'Прочие модели',
      fallbackHint: 'Не используется: цена всегда из источника.',
      rateSource: 'ставок',
      pinnedTag: 'своя',
      autoTag: 'авто',
      noRate: 'ставка не задана',
      sessionsTitle: 'Сессии',
      tokens: 'Токены',
      emptySession: 'Пустая сессия',
      emptyHint: 'Открыта, но ни одного сообщения не отправлено',
      showEmpty: 'показать пустые',
      hideEmpty: 'скрыть пустые',
      currency: 'Валюта',
      fxRange: 'курс по дням',
      fxPinned: 'покупка',
      fxPinPlaceholder: '102.00',
      fxPin: 'Зафиксировать',
      fxPinAll: 'На всё',
      fxPinHint: 'Курс, по которому вы покупаете доллары. Применяется с сегодняшнего дня; прошлые дни не меняются.',
      fxPinAllHint: 'Применить этот курс ко всей истории, пересчитав прошлые дни.',
      fxResetHint: 'Вернуть курс ЦБ РФ.',
      resetFx: 'Сброс',
      showSubagents: 'показать субагентов',
      hideSubagents: 'скрыть субагентов',
      editDates: 'Изменить даты',
      saveDates: 'ОК',
      cancel: 'Отмена',
      resetDates: 'Сброс',
      edited: 'изменено',
      own: 'свои',
      includingSubagents: 'включая субагентов',
      chatTag: 'чат',
      chatOne: 'чат',
      chatFew: 'чата',
      chatMany: 'чатов',
      folder: 'папка',
      folderFlat: 'Все чаты',
      folderGrouped: 'По папкам',
      noFolder: 'Без папки',
      folderHint: 'папка — рабочий каталог сессии',
      sessOne: 'сессия',
      sessFew: 'сессии',
      sessMany: 'сессий',
      modelOne: 'модель',
      modelFew: 'модели',
      modelMany: 'моделей',
      requestLabel: 'Запрос',
      requestOne: 'запрос',
      requestFew: 'запроса',
      requestMany: 'запросов',
      sortHint: 'Сортировать по этому столбцу',
      statsNav: 'Статистика',
      settingsNav: 'Настройки',
      accountsNav: 'Аккаунты',
      subTabAccounts: 'Аккаунты',
      subTabPrompts: 'Промты и лимиты',
      heatCheap: 'дешёвый день',
      heatRich: 'дорогой день',
      heatMax: 'самый дорогой',
      statsTitle: 'Статистика',
      statsSubtitle: 'Когда, сколько и на какой модели тратились токены.',
      overallTitle: 'В целом',
      foldOpen: 'Развернуть',
      foldClose: 'Свернуть',
      newestFirst: 'сначала новые',
      goTitle: 'OpenCode Go — лимиты',
      goRefresh: 'Обновить',
      goRolling: 'За 5 часов',
      goWeekly: 'За неделю',
      goMonthly: 'За месяц',
      goMonthUsed: 'Использовано за месяц',
      goCurrentPace: 'При текущем темпе',
      goForecast: 'Прогноз',
      goUsageLegend: 'Использование',
      goLimit: 'Месячный лимит',
      goAvg: 'В среднем',
      goPerDay: 'в день',
      goValidUntil: 'Действует до',
      goBalance: 'Доступный баланс',
      goNoBalance: 'средств нет',
      goLoading: 'Загрузка лимитов…',
      goNoKey: 'Нет ключа OPENCODE_GO_API_KEY — лимиты недоступны',
      goError: 'Не удалось получить лимиты OpenCode Go',
      goUpdated: 'обновлено',
      colRequests: 'Запр.',
      colCache: 'Кэш',
      colShare: 'Доля',
      colAvg: 'Ср. запрос',
      colCost: 'Итого',
      avgRequest: 'Средний запрос',
      maxRequest: 'Самый дорогой',
      minRequest: 'Самый дешёвый',
      requestsShort: 'Запросов',
      cacheTitle: 'Кэш',
      cacheToday: 'сегодня',
      cacheWeek: 'за 7 дней',
      cachedPrefix: 'кэшированный префикс',
      cacheStable: 'префикс стабилен',
      cacheUnstable: 'префикс нестабилен',
      cacheExpired: 'кэш истёк по паузе',
      modelsTitle: 'Модели',
      historyTitle: 'История',
      historyHint: 'Нажмите на сессию — покажу, когда и сколько она потратила.',
      compositionTitle: 'Из чего стоимость',
      compositionHint: '≈ по журналу сессии',
      compositionNote: 'Деньги делятся по доле токенов в запросах; счёт от провайдера — точный.',
      compositionOwn: 'Этот чат',
      compositionBranch: 'Вся ветка',
      compositionInherited: 'Этот чат продолжает другой: запросы из начала журнала оплачены там и здесь не считаются',
      compositionEmpty: 'Своих запросов ещё не было — история перешла из другого чата, платили за неё там.',
      forkTag: 'продолжение',
      forkHint: 'Чат начат с готовой переписки: она бесплатна здесь, платили за неё в исходном чате',
      compositionPartial: 'Учтены не все: прочитано журналов',
      injectTitle: 'Внедрённый контекст',
      injectHint: 'то, что вы не писали, но оно едет в каждом запросе',
      pluginsTitle: 'Плагины',
      pluginsHint: 'деньги по наборам инструментов',
      pluginName: 'Плагин',
      unusedTools: 'не вызывались',
      unusedTool: 'не вызывался',
      deadTitle: 'Что можно отключить',
      deadHint: 'платите за схему, ни одного вызова',
      groupsTitle: 'Группы инструментов',
      groupsHint: 'по-русски, без имён на латинице',
      groupRead: 'Чтение файлов',
      groupEdit: 'Правки файлов',
      groupShell: 'Терминал',
      groupBrowser: 'Браузер',
      groupWeb: 'Поиск в интернете',
      groupAgents: 'Субагенты',
      groupSchedule: 'Планировщик',
      groupUi: 'Интерфейс и превью',
      groupSystem: 'Внутренние данные',
      groupOther: 'Прочее',
      turnRequests: 'запросов',
      turnTools: 'инструментов',
      turnIn: 'вход',
      turnCache: 'из кэша',
      turnOut: 'выход',
      pageOne: 'страница',
      pageFew: 'страницы',
      pageMany: 'страниц',
      unitsTokens: 'токенов',
      tokenSwitchHint: 'нажмите, чтобы показать в другой единице',
      toolsTitle: 'Инструменты',
      toolsHint: 'схема едет в каждом запросе, результат оплачивается один раз',
      toolName: 'Инструмент',
      toolCalls: 'Вызовы',
      toolSchema: 'Схема',
      toolResult: 'Результат',
      toolResultShort: 'результат',
      catSystem: 'Системный промпт',
      catTools: 'Схемы инструментов',
      catUser: 'Ваши сообщения',
      catInject: 'Внедрённый контекст',
      catSkill: 'Скиллы',
      catAssistant: 'Прошлые ответы',
      catResults: 'Результаты инструментов',
      catReasoning: 'Рассуждения',
      catAnswer: 'Ответ',
      historyEmpty: 'Запросов нет.',
      turnsShort: 'ходов',
      stepsShort: 'шагов',
      contextShort: 'контекст',
      ofWord: 'из',
      requestsTable: 'Запросы',
      when: 'Когда',
      cacheShare: 'Кэш',
      searchLabel: 'Поиск',
      sortCost: 'Стоимость',
      sortAvg: 'Средний',
      sortMax: 'Максимум',
      sortActivity: 'Активность',
      sortName: 'Имя',
      settingsTitle: 'Аккаунты',
      settingsSubtitle: 'Кто заплатил за токены: пополнения, свой курс, общий лимит.',
      budgetTitle: 'Бюджет',
      dayBudget: 'День, $',
      monthBudget: 'Месяц, $',
      warnAt: 'Порог, %',
      softStop: 'Упоминать в промпте экономного режима',
      spentToday: 'сегодня',
      spentMonth: 'месяц',
      forecast: 'прогноз',
      expensiveHour: 'дорогой час',
      topSessions: 'Топ сессий дня',
      maxTokensTitle: 'Лимиты вывода',
      maxTokensHint: 'Рекомендация для человека и журнала; в провайдер не пишется.',
      taskChat: 'чат',
      taskExtract: 'извлечение',
      taskCode: 'код',
      taskAgent: 'агент',
      cacheTrack: 'Отслеживать кэш',
      cacheWarnBelow: 'Порог hit rate',
      cacheStreak: 'Нулей подряд',
      cacheTtl: 'Пауза «кэш истёк», ч',
      cacheMinInput: 'Мин. ввод',
      journalTitle: 'Журнал',
      journalEnabled: 'Вести журнал',
      journalKeep: 'Строк в PROMPT.md',
      journalTailTitle: 'Последние записи',
      patchTitle: 'Патч maxTokens',
      patchHint: 'Только текст: файл профиля не меняется.',
      patchGenerate: 'Сгенерировать',
      patchCopy: 'Скопировать',
      patchCopied: 'Скопировано',
      patchEmpty: 'Нажмите «Сгенерировать»',
      patchUnavailable: 'Провайдер не найден',
      patchTarget: 'Запись',
      patchCeiling: 'Потолок',
      saveFail: 'Не сохранено',
      invalid: 'Проверьте значения',
      warningsTitle: 'Предупреждения',
      noWarnings: 'Предупреждений нет',
      severityWarn: 'внимание',
      severityRisk: 'риск',
      severityInfo: 'заметка',
      showAll: 'показать все',
      hideWord: 'свернуть',
      cacheIdle: 'кэш истёк',
      prefixUnstable: 'префикс изменился',
      budgetWarn: 'бюджет',
      accountsTitle: 'Аккаунты',
      accountsHint: 'кто заплатил за токены: пополнения, свой курс, общий лимит',
      accSpent: 'потрачено',
      accDeposited: 'пополнено',
      accRemaining: 'осталось',
      accOverdrawn: 'перерасход',
      accLimit: 'лимит',
      accLimitOnce: 'разовый',
      accLimitMonthly: 'месячный',
      accLimitShared: 'общий на все модели',
      accRate: 'курс',
      accPlan: 'подписка',
      accAmount: 'сумма',
      accModelsTitle: 'Кто сколько съел',
      listPrice: 'по прайсу API',
      updatingNumbers: 'Показываю прошлый расчёт, обновляю…',
      accFree: 'бесплатно',
      accDealHint: 'Сколько выгоды даёт подписка: во сколько раз больше лимит, чем стоит сама подписка',
      accDealActualize: 'Актуализировать выгоду',
      accDealWorking: 'Считаю…',
      accDealDone: 'Пересчитано',
      accDealLine: 'по прайсу → из кошелька:',
      accDealFreeLine: 'модели этой подписки для вас бесплатны — из кошелька ничего не уходит',
      accDealSaved: 'выгода',
      accDealMult: 'во сколько раз больше лимит',
      accDealUpTo: 'до',
      accDealFree: 'бесплатные модели',
      accEmpty: 'Аккаунтов пока нет — модели считаются по общей таблице тарифов.',
      accNotConfigured: 'не настроен',
      accAdd: 'Добавить аккаунт',
      accSave: 'Сохранить аккаунты',
      accSaved: 'Сохранено',
      accTopUps: 'Пополнения',
      accLimits: 'Лимиты',
      accAddTopUp: '+ пополнение',
      accAddLimit: '+ лимит',
      accKindTokens: 'токены',
      accKindSubscription: 'подписка',
      accDate: 'дата',
      accTitleField: 'название',
      accNote: 'заметка',
      accRates: 'Свои ставки',
      accRatesHint: 'пусто — цена из общей таблицы; суммы в $ за 1M токенов',
      accRateIn: 'вход $/1M',
      accRateOut: 'выход $/1M',
      accAddRate: '+ ставка',
      accRemove: 'удалить',
      accProvider: 'поставщик',
      accPlanName: 'план',
      accPlanMonth: '$/мес',
      accRenewDay: 'день продления',
      accNoProvider: 'все поставщики уже добавлены',
      accNet: 'остаток',
    };

    const LOCALE_EN = {
      nav: 'Costs & analytics',
      tabUsage: 'Costs',
      applyAll: 'Apply',
      applySection: 'Apply',
      revert: 'Revert',
      revertHint: 'Restore the last saved values',
      resetDefaults: 'Reset all',
      defaultsHint: 'Restore defaults for every section, output limits included; press Apply to persist',
      disableAll: 'Disable',
      enableAll: 'Enable',
      toggleHint: 'Turns every rule off: no warnings, no patch. Monitoring and the journal keep running.',
      disabledBanner: 'Settings are off: rules and warnings do nothing, no patch is generated. Monitoring and the journal still work.',
      effectLegend: 'What acts: the journal writes local files; budgets and cache only warn and never block; output limits act only through a provider patch you apply by hand, and that applies to every session.',
      defaultsFilled: 'Defaults filled in — press Apply',
      heatTitle: 'Daily activity',
      heatHint: '26 weeks, colour is the day cost',
      allSessionsHistory: 'History of all sessions',
      grainDay: 'Day',
      grainWeek: 'Week',
      grainMonth: 'Month',
      promptTitle: 'Settings prompt',
      promptHint: 'Ready text with the current values — paste it into any chat.',
      promptGenerate: 'Generate prompt',
      promptEmpty: 'Press Generate prompt',
      economyPromptTitle: 'Economy-mode prompt',
      economyPromptHint: 'This is the text that lands in PROMPT.md; copy and paste into a chat.',
      patchPromptTitle: 'Patch request',
      patchPromptHint: 'A request that asks an agent to apply the patch in the current chat.',
      patchPromptGenerate: 'Generate patch request',
      patchPromptEmpty: 'Generate the patch above first, then the request.',
      patchScope: 'A provider patch applies to the whole profile, not to one chat: DSH has no per-chat limit.',
      promptIntro: 'DSH economy mode. My spend and cache settings:',
      promptRules: 'Rules: never block model requests; budgets are warnings; maxTokens is applied only through a provider patch; PROMPT.md is read on demand.',
      hintBudget: 'The percent of the limit where a warning appears. Nothing is blocked.',
      hintOutput: 'Guidance only: the generated provider patch writes the "agent" value. "Extract" and "code" are journal labels and change nothing.',
      hintHitRate: 'Session warns when the share of input served from cache falls below this.',
      hintStreak: 'This many large requests in a row without cache means "prefix changed" (system prompt or tools broke it).',
      hintTtl: 'A longer pause explains zero cache as expiry rather than a broken prefix; reported separately.',
      hintMinInput: 'Requests below this token count are ignored by those checks: a tiny prompt never populates the cache.',
      allSessions: 'All sessions',
      pickedSession: 'Picked session',
      shareOfSpend: 'Share of spend',
      title: 'Expenses',
      subtitle: 'Tokens, model requests, and tool calls across every session.',
      today: 'Today',
      allTime: 'All time',
      inputTokens: 'Input',
      outputTokens: 'Output',
      cacheHit: 'cached',
      modelRequests: 'Requests',
      toolCalls: 'Tools',
      cost: 'Cost',
      session: 'Session',
      date: 'Created',
      lastActivity: 'Activity',
      priceHit: 'Cache, ₽/1M',
      priceMiss: 'Input, ₽/1M',
      priceOut: 'Output, ₽/1M',
      autoLine: 'auto',
      daysShort: 'days',
      save: 'Save',
      saved: 'Saved',
      saving: 'Saving…',
      refresh: 'Refresh',
      refreshPrices: 'Fetch prices',
      refreshing: 'Fetching prices…',
      loading: 'Loading…',
      empty: 'No sessions yet.',
      error: 'Could not read the data',
      approx: 'approx.',
      dockChat: 'this chat',
      dockAgents: 'subagents',
      dockTotal: 'total',
      dockOpen: 'Open costs and analytics for this chat',
      subagent: 'subagent',
      subagents: 'subagents',
      subagentOne: 'subagent',
      subagentFew: 'subagents',
      subagentMany: 'subagents',
      live: 'live',
      noPrice: 'no rate',
      tariffTitle: 'Rates by model',
      tariffHint: 'Priced on the day of the operation: DeepSeek charges peak and off-peak, ApiMira bills exactly. Your own rate wins.',
      model: 'Model',
      source: 'Source',
      fx: 'USD rate',
      fxHint: 'Central Bank of Russia, per day.',
      addModel: 'Add model',
      modelPlaceholder: 'e.g. deepseek-v4-pro',
      remove: 'Remove',
      fallback: 'Other models',
      fallbackHint: 'Unused: the price always comes from a source.',
      rateSource: 'rates',
      pinnedTag: 'own',
      autoTag: 'auto',
      noRate: 'no rate set',
      sessionsTitle: 'Sessions',
      tokens: 'Tokens',
      emptySession: 'Empty session',
      emptyHint: 'Opened but never sent a message',
      showEmpty: 'show empty',
      hideEmpty: 'hide empty',
      currency: 'Currency',
      fxRange: 'daily rate',
      fxPinned: 'purchase',
      fxPinPlaceholder: '102.00',
      fxPin: 'Pin rate',
      fxPinAll: 'All days',
      fxPinHint: 'The rate you buy dollars at. Applies from today; past days keep their own rate.',
      fxPinAllHint: 'Apply this rate to the whole history, restating past days.',
      fxResetHint: 'Return to the Central Bank quotations.',
      resetFx: 'Reset',
      showSubagents: 'show subagents',
      hideSubagents: 'hide subagents',
      editDates: 'Edit dates',
      saveDates: 'OK',
      cancel: 'Cancel',
      resetDates: 'Reset',
      edited: 'edited',
      own: 'own',
      includingSubagents: 'incl. subagents',
      chatTag: 'chat',
      chatOne: 'chat',
      chatFew: 'chats',
      chatMany: 'chats',
      folder: 'folder',
      folderFlat: 'All chats',
      folderGrouped: 'By folder',
      noFolder: 'No folder',
      folderHint: 'folder — the Session working directory',
      sessOne: 'session',
      sessFew: 'sessions',
      sessMany: 'sessions',
      modelOne: 'model',
      modelFew: 'models',
      modelMany: 'models',
      requestLabel: 'Request',
      requestOne: 'request',
      requestFew: 'requests',
      requestMany: 'requests',
      sortHint: 'Sort by this column',
      statsNav: 'Statistics',
      settingsNav: 'Settings',
      accountsNav: 'Accounts',
      subTabAccounts: 'Accounts',
      subTabPrompts: 'Prompts and limits',
      heatCheap: 'cheap day',
      heatRich: 'expensive day',
      heatMax: 'peak',
      statsTitle: 'Statistics',
      statsSubtitle: 'When the tokens were spent, how much, and on which model.',
      overallTitle: 'Overall',
      foldOpen: 'Expand',
      foldClose: 'Collapse',
      newestFirst: 'newest first',
      goTitle: 'OpenCode Go limits',
      goRefresh: 'Refresh',
      goRolling: 'Last 5 hours',
      goWeekly: 'This week',
      goMonthly: 'This month',
      goMonthUsed: 'Used this month',
      goCurrentPace: 'At the current pace',
      goForecast: 'Forecast',
      goUsageLegend: 'Usage',
      goLimit: 'Monthly limit',
      goAvg: 'Average',
      goPerDay: 'per day',
      goValidUntil: 'Valid until',
      goBalance: 'Available balance',
      goNoBalance: 'no funds',
      goLoading: 'Loading limits…',
      goNoKey: 'No OPENCODE_GO_API_KEY — limits unavailable',
      goError: 'Could not get OpenCode Go limits',
      goUpdated: 'updated',
      colRequests: 'Req.',
      colCache: 'Cache',
      colShare: 'Share',
      colAvg: 'Avg req',
      colCost: 'Total',
      avgRequest: 'Average request',
      maxRequest: 'Most expensive',
      minRequest: 'Cheapest',
      requestsShort: 'Requests',
      cacheTitle: 'Cache',
      cacheToday: 'today',
      cacheWeek: 'last 7 days',
      cachedPrefix: 'cached prefix',
      cacheStable: 'prefix is stable',
      cacheUnstable: 'prefix changed',
      cacheExpired: 'cache expired after pause',
      modelsTitle: 'Models',
      historyTitle: 'History',
      historyHint: 'Click a session to see when and how much it spent.',
      compositionTitle: 'What the cost is made of',
      compositionHint: '≈ from the session journal',
      compositionNote: 'Money is split by each category\'s share of the tokens; the provider bill is the exact number.',
      compositionOwn: 'This chat',
      compositionBranch: 'Whole branch',
      compositionInherited: 'This chat continues another one: the requests it inherited were paid there and are not counted here',
      compositionEmpty: 'No requests of its own yet — the history came from another chat and was paid for there.',
      forkTag: 'continued',
      forkHint: 'Started from an existing conversation: its history costs nothing here, it was paid in the original chat',
      compositionPartial: 'Not every journal was read:',
      injectTitle: 'Injected context',
      injectHint: 'what you did not write, yet it rides in every request',
      pluginsTitle: 'Plugins',
      pluginsHint: 'money by tool set',
      pluginName: 'Plugin',
      unusedTools: 'never called',
      unusedTool: 'never called',
      deadTitle: 'Safe to switch off',
      deadHint: 'you pay for the schema, it was never called',
      groupsTitle: 'Tool groups',
      groupsHint: 'in plain words, no wire names',
      groupRead: 'Reading files',
      groupEdit: 'Editing files',
      groupShell: 'Terminal',
      groupBrowser: 'Browser',
      groupWeb: 'Web search',
      groupAgents: 'Subagents',
      groupSchedule: 'Scheduler',
      groupUi: 'Interface and previews',
      groupSystem: 'Internal data',
      groupOther: 'Other',
      turnRequests: 'requests',
      turnTools: 'tools',
      turnIn: 'in',
      turnCache: 'cached',
      turnOut: 'out',
      pageOne: 'page',
      pageFew: 'pages',
      pageMany: 'pages',
      unitsTokens: 'tokens',
      tokenSwitchHint: 'click to show it in the other unit',
      toolsTitle: 'Tools',
      toolsHint: 'the schema rides in every request, the result is paid once',
      toolName: 'Tool',
      toolCalls: 'Calls',
      toolSchema: 'Schema',
      toolResult: 'Result',
      toolResultShort: 'result',
      catSystem: 'System prompt',
      catTools: 'Tool schemas',
      catUser: 'Your messages',
      catInject: 'Injected context',
      catSkill: 'Skills',
      catAssistant: 'Earlier answers',
      catResults: 'Tool results',
      catReasoning: 'Reasoning',
      catAnswer: 'Answer',
      historyEmpty: 'No requests.',
      turnsShort: 'turns',
      stepsShort: 'steps',
      contextShort: 'context',
      ofWord: 'of',
      requestsTable: 'Requests',
      when: 'When',
      cacheShare: 'Cache',
      searchLabel: 'Search',
      sortCost: 'Cost',
      sortAvg: 'Average',
      sortMax: 'Maximum',
      sortActivity: 'Activity',
      sortName: 'Name',
      settingsTitle: 'Accounts',
      settingsSubtitle: 'Who paid for the tokens: top-ups, your rate, a shared limit.',
      budgetTitle: 'Budget',
      dayBudget: 'Day, $',
      monthBudget: 'Month, $',
      warnAt: 'Warn at, %',
      softStop: 'Mention in the economy-mode prompt',
      spentToday: 'today',
      spentMonth: 'month',
      forecast: 'forecast',
      expensiveHour: 'expensive hour',
      topSessions: 'Top sessions today',
      maxTokensTitle: 'Output limits',
      maxTokensHint: 'Guidance for a person and the journal; never written to the provider.',
      taskChat: 'chat',
      taskExtract: 'extract',
      taskCode: 'code',
      taskAgent: 'agent',
      cacheTrack: 'Track cache',
      cacheWarnBelow: 'Hit-rate threshold',
      cacheStreak: 'Zeros in a row',
      cacheTtl: 'Cache-expired pause, h',
      cacheMinInput: 'Min prompt tokens',
      journalTitle: 'Journal',
      journalEnabled: 'Keep the journal',
      journalKeep: 'Lines in PROMPT.md',
      journalTailTitle: 'Recent entries',
      patchTitle: 'maxTokens patch',
      patchHint: 'Text only: the profile file is never written.',
      patchGenerate: 'Generate',
      patchCopy: 'Copy',
      patchCopied: 'Copied',
      patchEmpty: 'Press Generate',
      patchUnavailable: 'Provider entry not found',
      patchTarget: 'Entry',
      patchCeiling: 'Ceiling',
      saveFail: 'Not saved',
      invalid: 'Check the values',
      warningsTitle: 'Warnings',
      noWarnings: 'No warnings',
      severityWarn: 'attention',
      severityRisk: 'risk',
      severityInfo: 'note',
      showAll: 'show all',
      hideWord: 'collapse',
      cacheIdle: 'cache expired',
      prefixUnstable: 'prefix changed',
      budgetWarn: 'budget',
      accountsTitle: 'Accounts',
      accountsHint: 'who paid for the tokens: top-ups, own rate, one shared limit',
      accSpent: 'spent',
      accDeposited: 'deposited',
      accRemaining: 'left',
      accOverdrawn: 'overdrawn',
      accLimit: 'limit',
      accLimitOnce: 'one-off',
      accLimitMonthly: 'monthly',
      accLimitShared: 'shared across models',
      accRate: 'rate',
      accPlan: 'subscription',
      accAmount: 'amount',
      accModelsTitle: 'Who consumed what',
      listPrice: 'at API list price',
      updatingNumbers: 'Showing the last count, refreshing…',
      accFree: 'free',
      accDealHint: 'What the subscription is worth: how many times more allowance it buys than its own fee',
      accDealActualize: 'Recompute value',
      accDealWorking: 'Counting…',
      accDealDone: 'Recomputed',
      accDealLine: 'list price → from the wallet:',
      accDealFreeLine: 'this subscription’s models are free for you — nothing leaves the wallet',
      accDealSaved: 'saved',
      accDealMult: 'how many times the allowance multiplies the fee',
      accDealUpTo: 'up to',
      accDealFree: 'free models',
      accEmpty: 'No accounts yet — models price from the shared tariff.',
      accNotConfigured: 'not set up',
      accAdd: 'Add account',
      accSave: 'Save accounts',
      accSaved: 'Saved',
      accTopUps: 'Top-ups',
      accLimits: 'Limits',
      accAddTopUp: '+ top-up',
      accAddLimit: '+ limit',
      accKindTokens: 'tokens',
      accKindSubscription: 'subscription',
      accDate: 'date',
      accTitleField: 'name',
      accNote: 'note',
      accRates: 'Custom rates',
      accRatesHint: 'empty — price comes from the shared tariff; amounts in USD per 1M tokens',
      accRateIn: 'input $/1M',
      accRateOut: 'output $/1M',
      accAddRate: '+ rate',
      accRemove: 'remove',
      accProvider: 'provider',
      accPlanName: 'plan',
      accPlanMonth: '$/month',
      accRenewDay: 'renewal day',
      accNoProvider: 'every provider is already added',
      accNet: 'net',
    };

    /** Translation seat shared by the panel and its children. */
    const LocaleContext = React.createContext((key) => key);

    /** Group separators in the active locale, without a hard dependency on it. */
    function formatInt(value) {
      try {
        return new Intl.NumberFormat().format(value);
      } catch {
        return String(value);
      }
    }

    /** Compact token counts so a wide table stays readable. */
    function formatTokens(value) {
      if (value < 1000) return formatInt(value);
      if (value < 1e6) return `${(value / 1000).toFixed(value < 1e4 ? 1 : 0)}K`;
      return `${(value / 1e6).toFixed(2)}M`;
    }

    /** Roubles with enough precision that a fraction of a kopeck stays visible. */
    function formatRub(value) {
      if (!Number.isFinite(value) || value <= 0) return '0';
      if (value < 1) return value.toFixed(3);
      if (value < 100) return value.toFixed(2);
      return value.toFixed(0);
    }

    /** A multiplier without its trailing zeroes: `×10`, not `×10.00`. */
    function formatMult(value) {
      const number = Number(value);
      if (!Number.isFinite(number) || number <= 0) return '—';
      return String(Number(number.toFixed(2)));
    }

    /** Money with the currency mark. */
    function rub(value) {
      return `${formatRub(value)} ₽`;
    }

    /** Dollars, with the extra digits a sub-cent amount needs to stay readable. */
    function formatUsd(value) {
      if (!Number.isFinite(value) || value <= 0) return '0';
      if (value < 0.01) return value.toFixed(4);
      if (value < 1) return value.toFixed(3);
      if (value < 100) return value.toFixed(2);
      return value.toFixed(1);
    }

    /** Dollars with the currency mark. */
    function usd(value) {
      return `$${formatUsd(value)}`;
    }

    /** Yuan, at the same precision rules. */
    function yuan(value) {
      return `¥${formatUsd(value)}`;
    }

    /**
     * Format one amount in the currency the panel is showing.
     * @param {number} roubles - the amount in roubles.
     * @param {number} dollars - the same amount in dollars.
     * @param {number} yuanAmount - the same amount in yuan.
     * @param {'rub'|'usd'|'cny'} currency - which to show.
     * @returns {string} the formatted amount with its mark.
     */
    function money(roubles, dollars, yuanAmount, currency) {
      if (currency === 'usd') return usd(dollars ?? 0);
      if (currency === 'cny') return yuan(yuanAmount ?? 0);
      return rub(roubles ?? 0);
    }

    const CURRENCY_KEY = 'dsh-expenses:currency';
    /** Cached preference, so every panel and the receipt agree without a context. */
    let currencyCache = null;
    const currencyListeners = new Set();

    /** Read the stored currency preference once. */
    function readCurrency() {
      if (currencyCache !== null) return currencyCache;
      try {
        const stored = window.localStorage.getItem(CURRENCY_KEY);
        currencyCache = stored === 'usd' || stored === 'cny' ? stored : 'rub';
      } catch {
        currencyCache = 'rub';
      }
      return currencyCache;
    }

    /**
     * Share one currency choice between the panel and the composer receipt.
     * @returns {[string, (next: string) => void]} the current currency and a setter.
     */
    function useCurrency() {
      const [currency, setCurrency] = React.useState(readCurrency);
      React.useEffect(() => {
        const onChange = (next) => setCurrency(next);
        currencyListeners.add(onChange);
        return () => { currencyListeners.delete(onChange); };
      }, []);
      const set = React.useCallback((next) => {
        currencyCache = next;
        try {
          window.localStorage.setItem(CURRENCY_KEY, next);
        } catch {
          // A blocked storage only means the choice does not survive a reload.
        }
        for (const listener of currencyListeners) listener(next);
      }, []);
      return [currency, set];
    }

    const UNITS_KEY = 'dsh-expenses:units';
    /** Cached unit preference, shared by every table without a context. */
    let unitsCache = null;
    const unitsListeners = new Set();

    /**
     * Read the stored unit preference once.
     * @returns {'tokens'|'pages'} the stored unit, tokens by default.
     */
    function readUnits() {
      if (unitsCache !== null) return unitsCache;
      try {
        unitsCache = window.localStorage.getItem(UNITS_KEY) === 'pages' ? 'pages' : 'tokens';
      } catch {
        unitsCache = 'tokens';
      }
      return unitsCache;
    }

    /**
     * Share one unit choice between every table that draws token counts.
     * @returns {['tokens'|'pages', (next: string) => void]} the unit and a setter.
     */
    function useUnits() {
      const [units, setUnits] = React.useState(readUnits);
      React.useEffect(() => {
        const onChange = (next) => setUnits(next);
        unitsListeners.add(onChange);
        return () => { unitsListeners.delete(onChange); };
      }, []);
      const set = React.useCallback((next) => {
        unitsCache = next === 'pages' ? 'pages' : 'tokens';
        try {
          window.localStorage.setItem(UNITS_KEY, unitsCache);
        } catch {
          // A blocked storage only means the choice does not survive a reload.
        }
        for (const listener of unitsListeners) listener(unitsCache);
      }, []);
      return [units, set];
    }

    /** One page of dense text is roughly 750 tokens: a unit a person can picture. */
    const TOKENS_PER_PAGE = 750;

    /**
     * How many pages of text a token count is worth.
     * @param {number} tokens - the token count.
     * @returns {number} whole pages, at least one.
     */
    function pagesOf(tokens) {
      const count = Number(tokens) || 0;
      return count <= 0 ? 0 : Math.max(1, Math.round(count / TOKENS_PER_PAGE));
    }

    /**
     * A token count said in pages, with the approximation mark.
     * @param {number} tokens - the token count.
     * @param {(key: string) => string} t - the translator.
     * @returns {string} the sentence.
     */
    function pagesLabel(tokens, t) {
      const pages = pagesOf(tokens);
      return `${t('approx')} ${formatInt(pages)} ${plural(pages, t('pageOne'), t('pageFew'), t('pageMany'))}`;
    }

    /**
     * A token count that can be read in pages.
     *
     * Hovering states the other unit; clicking swaps every count in the panel, so
     * a person who thinks in pages does not have to convert in their head.
     * @param {{ value: number, className?: string }} props - the count to draw.
     * @returns {object} the button.
     */
    function TokenCount({ value, className }) {
      const t = React.useContext(LocaleContext);
      const [units, setUnits] = useUnits();
      const count = Number(value) || 0;
      const label = units === 'pages' ? pagesLabel(count, t) : formatTokens(count);
      const title = units === 'pages'
        ? `${formatInt(count)} ${t('unitsTokens')}`
        : pagesLabel(count, t);
      return h('button', {
        type: 'button',
        className: `exp-token-switch${className ? ` ${className}` : ''}`,
        title,
        onClick: () => setUnits(units === 'pages' ? 'tokens' : 'pages'),
      }, label);
    }

    /** Local calendar day key for a millisecond timestamp. */
    function dayKey(ms) {      const date = new Date(ms);
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${date.getFullYear()}-${month}-${day}`;
    }

    /** Short local date and time. */
    function formatDate(ms) {
      try {
        return new Intl.DateTimeFormat(undefined, {
          day: '2-digit', month: '2-digit', year: '2-digit',
          hour: '2-digit', minute: '2-digit',
        }).format(new Date(ms));
      } catch {
        return new Date(ms).toLocaleString();
      }
    }

    /**
     * Short local date: day and month, for chart axes and reset labels.
     * @param {number} ms - timestamp.
     * @returns {string} e.g. `24 дек.`
     */
    function shortDayText(ms) {
      try {
        return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(new Date(ms));
      } catch {
        return new Date(ms).toLocaleDateString();
      }
    }

    /**
     * Local clock time of an instant.
     * @param {number} ms - timestamp.
     * @returns {string} e.g. `19:57`
     */
    function shortTimeText(ms) {
      try {
        return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
      } catch {
        return new Date(ms).toLocaleTimeString();
      }
    }

    /**
     * Epoch milliseconds as the local `datetime-local` input value.
     * @param {number} ms - timestamp.
     * @returns {string} `YYYY-MM-DDTHH:mm` in the browser's zone.
     */
    function toLocalInput(ms) {
      const date = new Date(ms);
      const pad = (value) => String(value).padStart(2, '0');
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
        + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }

    /**
     * Parse a `datetime-local` value back to epoch milliseconds.
     * @param {string} value - input value.
     * @returns {number | null} timestamp, or null when unreadable.
     */
    function fromLocalInput(value) {
      const parsed = Date.parse(String(value ?? ''));
      return Number.isFinite(parsed) ? parsed : null;
    }

    /** A model id without its provider prefix, for compact display. */
    function shortModel(id) {
      const parts = String(id ?? '').split('/');
      return parts.length > 1 ? parts.slice(1).join('/') : String(id ?? '');
    }

    /**
     * The last segment of a model id, which fits the narrow model column.
     *
     * `apimira/deepseek/deepseek-v4.1-flash` and `deepseek-account/deepseek-flash`
     * both end in the name a person recognises, without the routing prefixes.
     * @param {string} id - full model id.
     * @returns {string} the trailing model name.
     */
    function compactModel(id) {
      const parts = String(id ?? '').split('/');
      return parts[parts.length - 1];
    }

    /**
     * The account a model id belongs to.
     *
     * A model id starts with its provider, so the prefix is the account key —
     * the same rule the Host bills by, which keeps the two views consistent.
     * @param {string} id - full model id.
     * @returns {string} the account key.
     */
    function accountIdOfModel(id) {
      const text = String(id ?? '');
      const cut = text.indexOf('/');
      return cut > 0 ? text.slice(0, cut) : 'local';
    }

    /**
     * Russian plural form for a count.
     *
     * `1 субагент`, `2 субагента`, `5 субагентов` — a fixed suffix would read
     * as a bug in an otherwise polished panel.
     * @param {number} count - how many.
     * @param {string} one - form for 1, 21, 101…
     * @param {string} few - form for 2–4, 22–24…
     * @param {string} many - form for 0, 5–20, 25–30…
     * @returns {string} the matching form.
     */
    function plural(count, one, few, many) {
      const mod100 = count % 100;
      const mod10 = count % 10;
      if (mod100 >= 11 && mod100 <= 14) return many;
      if (mod10 === 1) return one;
      if (mod10 >= 2 && mod10 <= 4) return few;
      return many;
    }

    /** Remembered table order, so the table opens the way it was left. */
    const SORT_KEY = 'dsh-expenses:sort';
    /** Prefix of the last-painted payloads, so a panel opens with numbers, not a spinner. */
    const CACHE_PREFIX = 'dsh-expenses:cache:';
    /** The columns that can order the table; `date` is the newest-first default. */
    const SORT_FIELDS = ['date', 'activity', 'name', 'folder', 'model', 'input', 'output', 'requests', 'tools', 'cost'];

    /** The order a table opens in before anyone clicks a column. */
    function defaultSort() {
      return { key: 'date', dir: 'desc' };
    }

    /**
     * Read the stored sort order.
     * @returns {{ key: string, dir: 'asc'|'desc' }} the order to open with.
     */
    function readSort() {
      try {
        const raw = window.localStorage.getItem(SORT_KEY);
        const parsed = raw === null ? null : JSON.parse(raw);
        if (parsed !== null && SORT_FIELDS.includes(parsed.key)) {
          return { key: parsed.key, dir: parsed.dir === 'asc' ? 'asc' : 'desc' };
        }
      } catch {
        // A blocked or corrupt preference only means the default order.
      }
      return defaultSort();
    }

    /**
     * Store the sort order.
     * @param {{ key: string, dir: string }} sort - the order to keep.
     * @returns {void}
     */
    function writeSort(sort) {
      try {
        window.localStorage.setItem(SORT_KEY, JSON.stringify(sort));
      } catch {
        // A blocked storage only means the order is not remembered.
      }
    }

    /** Flat list or Sessions folded under their folder. */
    const FOLDER_MODE_KEY = 'dsh-expenses:folder-mode';

    /**
     * Read the stored view.
     * @returns {'all'|'folder'} the view to open with.
     */
    function readFolderMode() {
      try {
        return window.localStorage.getItem(FOLDER_MODE_KEY) === 'folder' ? 'folder' : 'all';
      } catch {
        return 'all';
      }
    }

    /**
     * Store the view.
     * @param {'all'|'folder'} mode - the view to keep.
     * @returns {void}
     */
    function writeFolderMode(mode) {
      try {
        window.localStorage.setItem(FOLDER_MODE_KEY, mode);
      } catch {
        // A blocked storage only means the view is not remembered.
      }
    }

    /**
     * The last segment of a working directory: what a person calls the folder.
     * @param {string|null} folder - an absolute directory path.
     * @returns {string} the folder's own name, or '' when there is none.
     */
    function folderName(folder) {
      const parts = String(folder ?? '').split(/[\\/]+/).filter((part) => part !== '');
      return parts.length === 0 ? '' : parts[parts.length - 1];
    }

    /**
     * The last answer the Host gave for one endpoint, kept so the panel can paint
     * immediately on the next visit.
     *
     * A cold fold walks every Session, so waiting for it leaves an empty screen
     * for a second or more on a large profile. The stored copy is only a first
     * coat: the fresh answer replaces it as soon as it arrives.
     * @param {string} key - endpoint name, `usage` or `stats`.
     * @returns {object | null} the stored payload, or null.
     */
    function readCachedPayload(key) {
      try {
        const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
        if (raw === null) return null;
        const parsed = JSON.parse(raw);
        return parsed !== null && typeof parsed === 'object' ? parsed : null;
      } catch {
        return null;
      }
    }

    /**
     * Keep one endpoint's answer for the next visit.
     * @param {string} key - endpoint name.
     * @param {object | null} payload - the answer to keep.
     * @returns {void}
     */
    function writeCachedPayload(key, payload) {
      try {
        const text = JSON.stringify(payload);
        // Browsers cap localStorage at a few megabytes; a payload that large is
        // not worth a failed write, and the Host answer comes anyway.
        if (text.length > 2_000_000) return;
        window.localStorage.setItem(`${CACHE_PREFIX}${key}`, text);
      } catch {
        // A blocked or full storage only means the next open waits again.
      }
    }

    /**
     * The model a row leans on most, which is what its model column states.
     *
     * A row that ran several models is named by the one that carried most of its
     * tokens, so the column answers "what is this session mostly running".
     * @param {object} row - a session or chat row.
     * @returns {string} the leading model id, or an empty string.
     */
    function leadingModel(row) {
      let best = null;
      for (const bucket of row.byModel ?? []) {
        if (best === null || (bucket.inputTokens ?? 0) > (best.inputTokens ?? 0)) best = bucket;
      }
      return best?.model ?? '';
    }

    /** One summary card. */
    function Card({ name, totals, t, currency }) {
      const row = (label, value, key) => h('div', { className: 'exp-card-row', key },
        h('span', null, label),
        h('b', null, value));
      return h('div', { className: 'exp-card' },
        h('div', { className: 'exp-card-name' }, name),
        row(t('inputTokens'), `${formatTokens(totals.inputTokens)} · ${totals.inputTokens + totals.cacheHitTokens > 0 ? Math.round(100 * totals.cacheHitTokens / (totals.inputTokens + totals.cacheHitTokens)) : 0}% ${t('cacheHit')}`, 'in'),
        row(t('outputTokens'), formatInt(totals.outputTokens), 'out'),
        row(t('modelRequests'), formatInt(totals.modelRequests), 'req'),
        row(t('toolCalls'), formatInt(totals.toolCalls), 'tool'),
        h('div', { className: 'exp-card-cost' },
          h('span', null, t('cost')),
          h('b', null, totals.unpriced > 0 && totals.cost === 0
            ? t('noPrice')
            : money(totals.cost, totals.costUsd, totals.costCny, currency))));
    }

    /** One editable rate row: a model's own rouble override, above its auto price. */
    function RateRow({ model, label, rate, auto, dealMult, t, onChange, onRemove }) {
      const dealTag = Number.isFinite(dealMult) && dealMult > 1
        ? h('span', { className: 'exp-tag exp-tag-edited', title: t('accDealMult') }, `×${String(Number(dealMult.toFixed(2)))}`)
        : null;
      const own = rate ?? { hit: 0, miss: 0, out: 0 };
      const isOwn = rate !== undefined;
      /** The automatic price in force now, so an empty override is not read as zero. */
      const autoLine = auto === undefined
        ? null
        : h('span', { className: 'exp-source' },
          `${t('autoLine')}: $${auto.rates.hit.toFixed(auto.rates.hit < 0.01 ? 4 : 3)}`
          + ` / $${auto.rates.miss.toFixed(auto.rates.miss < 0.01 ? 4 : 3)}`
          + ` / $${auto.rates.out.toFixed(auto.rates.out < 0.01 ? 4 : 3)}`
          + ` · ${auto.source}`);
      return h('tr', null,
        h('td', null,
          h('div', { className: 'exp-model-name', title: model }, label ?? model, dealTag),
          autoLine),
        h('td', null,
          h('span', { className: isOwn ? 'exp-tag exp-tag-edited' : 'exp-tag' },
            isOwn ? t('pinnedTag') : t('autoTag'))),
        h('td', { className: 'exp-num' },
          h('input', {
            className: 'exp-input',
            type: 'number', min: '0', step: '0.01',
            value: String(own.hit ?? 0),
            onChange: (event) => onChange(model, { ...own, hit: Number.parseFloat(event.target.value) || 0 }),
          })),
        h('td', { className: 'exp-num' },
          h('input', {
            className: 'exp-input',
            type: 'number', min: '0', step: '0.01',
            value: String(own.miss ?? 0),
            onChange: (event) => onChange(model, { ...own, miss: Number.parseFloat(event.target.value) || 0 }),
          })),
        h('td', { className: 'exp-num' },
          h('input', {
            className: 'exp-input',
            type: 'number', min: '0', step: '0.01',
            value: String(own.out ?? 0),
            onChange: (event) => onChange(model, { ...own, out: Number.parseFloat(event.target.value) || 0 }),
          })),
        h('td', { className: 'exp-num' },
          h('button', {
            type: 'button', className: 'exp-btn exp-btn-sm',
            onClick: () => onRemove(model),
            title: t('remove'),
          }, '×')));
    }

    /**
     * The inline editor for a Session's two dates.
     *
     * These move the row in the table without touching the Session log, which
     * the harness owns; the Host stores them as presentation overrides.
     */
    function DateEditor({ row, onSave, onReset, onCancel, t }) {
      const [created, setCreated] = React.useState(toLocalInput(row.createdAt));
      const [activity, setActivity] = React.useState(toLocalInput(row.lastActivity ?? row.createdAt));
      const [busy, setBusy] = React.useState(false);
      const submit = async () => {
        setBusy(true);
        try {
          await onSave({
            createdAt: fromLocalInput(created),
            lastActivity: fromLocalInput(activity),
          });
        } finally {
          setBusy(false);
        }
      };
      const field = (label, value, setValue, key) => h('div', { className: 'exp-date-field', key },
        h('span', { className: 'exp-date-label' }, label),
        h('input', {
          className: 'exp-date-input',
          type: 'datetime-local',
          value,
          onChange: (event) => setValue(event.target.value),
        }));
      return h('div', { className: 'exp-date-edit' },
        field(t('date'), created, setCreated, 'c'),
        field(t('lastActivity'), activity, setActivity, 'a'),
        h('div', { className: 'exp-date-actions' },
          h('button', {
            type: 'button', className: 'exp-btn exp-btn-sm exp-btn-primary',
            onClick: () => { void submit(); },
            disabled: busy,
          }, t('saveDates')),
          h('button', {
            type: 'button', className: 'exp-btn exp-btn-sm',
            onClick: () => { void onReset(); },
            disabled: busy,
          }, t('resetDates')),
          h('button', {
            type: 'button', className: 'exp-btn exp-btn-sm',
            onClick: onCancel,
            disabled: busy,
          }, t('cancel'))));
    }

    /** The panel: totals, tariff editor, and one nested row per Session. */
    function ExpensesPanel() {
      const t = React.useContext(LocaleContext);
      // The last answer is painted at once; the fresh one replaces it when it lands.
      const [state, setState] = React.useState(() => {
        const base = {
          status: 'loading', rows: [], topLevel: [], tariff: { manual: {}, usdRub: 0, fx: {} }, models: [],
        };
        const stored = readCachedPayload('usage');
        if (stored === null || !Array.isArray(stored.rows)) return base;
        return {
          ...base,
          rows: stored.rows,
          topLevel: stored.topLevel ?? [],
          models: stored.models ?? [],
          tariff: stored.tariff ?? base.tariff,
          effective: stored.effective ?? {},
          timeZone: stored.timeZone,
          status: 'ready',
          stale: true,
        };
      });
      const [draft, setDraft] = React.useState(() => {
        const stored = readCachedPayload('usage');
        const tariff = stored?.tariff ?? null;
        return tariff === null
          ? { manual: {}, usdRub: '' }
          : { manual: JSON.parse(JSON.stringify(tariff.manual ?? {})), usdRub: String(tariff.usdRub ?? 0) };
      });
      const [newModel, setNewModel] = React.useState('');
      // Accounts whose rate list is unfolded; every group starts closed.
      const [rateOpen, setRateOpen] = React.useState({});
      const [saveState, setSaveState] = React.useState('idle');
      const [pullState, setPullState] = React.useState('idle');
      const [note, setNote] = React.useState('');
      /** Roubles or dollars or yuan; the choice is shared with the composer receipt. */
      const [currency, setCurrency] = useCurrency();
      /** The rouble-per-dollar rate typed into the pin field. */
      const [fxDraft, setFxDraft] = React.useState('');
      const [fxState, setFxState] = React.useState('idle');
      /** Session ids whose sub-agents are unfolded. */
      const [expanded, setExpanded] = React.useState({});
      /** Which column orders the table, and in which direction. */
      const [sort, setSort] = React.useState(readSort);
      /** Flip a column: text starts A→Z, numbers start with the biggest. */
      const toggleSort = React.useCallback((key) => {
        setSort((previous) => (previous.key === key
          ? { key, dir: previous.dir === 'asc' ? 'desc' : 'asc' }
          : { key, dir: key === 'name' || key === 'model' || key === 'folder' ? 'asc' : 'desc' }));
      }, []);
      React.useEffect(() => { writeSort(sort); }, [sort]);
      /** Flat list, or Sessions folded under the folder they ran in. */
      const [folderMode, setFolderMode] = React.useState(readFolderMode);
      React.useEffect(() => { writeFolderMode(folderMode); }, [folderMode]);
      /** Folders the grouped view has been closed on. */
      const [closedFolders, setClosedFolders] = React.useState({});
      /** Empty Sessions stay hidden: they opened and spent nothing. */
      const [showEmpty, setShowEmpty] = React.useState(false);
      /** Session id whose date editor is open. */
      const [editing, setEditing] = React.useState(null);
      const alive = React.useRef(true);

      /** Pull the whole payload and reset the editable copy to what the Host holds. */
      const load = React.useCallback(async (quiet) => {
        if (quiet !== true) setState((previous) => ({ ...previous, status: previous.status === 'ready' ? 'ready' : 'loading' }));
        try {
          const response = await fetch(`${API}/usage`, { headers: { accept: 'application/json' } });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload = await response.json();
          if (!alive.current) return;
          writeCachedPayload('usage', payload);
          const tariff = payload.tariff ?? { manual: {}, usdRub: 0, fx: {} };
          setState({
            status: 'ready',
            stale: false,
            rows: payload.rows ?? [],
            topLevel: payload.topLevel ?? [],
            tariff,
            models: payload.models ?? [],
            effective: payload.effective ?? {},
            fxErrors: payload.fxErrors ?? [],
            timeZone: payload.timeZone,
          });
          setDraft({
            manual: JSON.parse(JSON.stringify(tariff.manual ?? {})),
            usdRub: String(tariff.usdRub ?? 0),
          });
        } catch (error) {
          if (!alive.current) return;
          setState((previous) => ({ ...previous, status: 'error', error: String(error?.message ?? error) }));
        }
      }, []);

      React.useEffect(() => {
        alive.current = true;
        void load();
        const timer = window.setInterval(() => { void load(true); }, REFRESH_MS);
        return () => {
          alive.current = false;
          window.clearInterval(timer);
        };
      }, [load]);

      /** Persist the manual rate overrides. */
      const save = React.useCallback(async (nextManual) => {
        const manual = nextManual ?? draft.manual;
        setSaveState('saving');
        try {
          const response = await fetch(`${API}/tariff`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ manual }),
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          setSaveState('saved');
          window.setTimeout(() => setSaveState('idle'), 1500);
          await load(true);
        } catch (error) {
          setSaveState('idle');
          setNote(`${t('error')}: ${String(error?.message ?? error)}`);
        }
      }, [draft.manual, load, t]);

      /** Edit one manual rate. */
      const changeRate = React.useCallback((model, next) => {
        setDraft((previous) => ({ ...previous, manual: { ...previous.manual, [model]: next } }));
      }, []);

      /** Drop a manual rate, returning the model to its automatic source. */
      const removeRate = React.useCallback((model) => {
        setDraft((previous) => {
          const manual = { ...previous.manual };
          delete manual[model];
          return { ...previous, manual };
        });
      }, []);

      /** Add the model typed into the "add" field. */
      const addRate = React.useCallback(() => {
        const model = newModel.trim();
        if (model.length === 0) return;
        setDraft((previous) => ({
          ...previous,
          manual: { ...previous.manual, [model]: previous.manual[model] ?? { hit: 0, miss: 0, out: 0 } },
        }));
        setNewModel('');
      }, [newModel]);

      /** Store the user's own dates for one Session. */
      const saveDates = React.useCallback(async (row, dates) => {
        try {
          const response = await fetch(`${API}/session-meta`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId: row.id, ...dates }),
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          setEditing(null);
          await load(true);
        } catch (error) {
          setNote(`${t('error')}: ${String(error?.message ?? error)}`);
        }
      }, [load, t]);

      /** Drop the overrides, restoring the dates the log states. */
      const resetDates = React.useCallback(async (row) => {
        try {
          await fetch(`${API}/session-meta`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId: row.id, createdAt: null, lastActivity: null }),
          });
          setEditing(null);
          await load(true);
        } catch (error) {
          setNote(`${t('error')}: ${String(error?.message ?? error)}`);
        }
      }, [load, t]);

      /**
       * Pin the rate this profile actually bought credit at.
       *
       * `today` keeps the bills already settled at their old rate and applies the
       * new one from now on; `all` restates the whole history at the new price;
       * `reset` returns to the Central Bank quotations.
       * @param {'today'|'all'|'reset'} apply - how far the rate reaches.
       */
      const pinFx = React.useCallback(async (apply) => {
        setFxState('saving');
        try {
          const rate = Number.parseFloat(String(fxDraft).replace(',', '.')) || 0;
          const response = await fetch(`${API}/fx`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ rate, apply }),
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          setFxState('saved');
          window.setTimeout(() => setFxState('idle'), 1500);
          await load(true);
        } catch (error) {
          setFxState('idle');
          setNote(`${t('error')}: ${String(error?.message ?? error)}`);
        }
      }, [fxDraft, load, t]);

      /** Ask the Host to pull every price source. */
      const pull = React.useCallback(async () => {
        setPullState('loading');
        setNote('');
        try {
          const response = await fetch(`${API}/refresh`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({}),
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const report = await response.json();
          const parts = [];
          if (report.usdRub > 0) parts.push(`${t('fx')}: ${report.usdRub} ₽`);
          if (Array.isArray(report.updated) && report.updated.length > 0) {
            parts.push(`${t('rateSource')}: ${report.updated.length}`);
          }
          if (Array.isArray(report.errors) && report.errors.length > 0) parts.push(report.errors.join('; '));
          setNote(parts.join(' · '));
          await load(true);
        } catch (error) {
          setNote(`${t('error')}: ${String(error?.message ?? error)}`);
        } finally {
          setPullState('idle');
        }
      }, [load, t]);

      const tariff = state.tariff ?? { manual: {}, usdRub: 0, fx: {} };
      const rows = state.rows ?? [];
      const byId = React.useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);
      const todayKey = dayKey(Date.now());

      /** Every model worth showing a rate for: seen in logs, or already typed. */
      const rateModels = [...new Set([
        ...(state.models ?? []),
        ...Object.keys(draft.manual ?? {}),
      ])].sort();

      /**
       * Total one day across every row, including sub-agents.
       *
       * Each row carries its own usage, so a plain sum is the grand total and
       * the parent's own row is not double-counted.
       */
      const totalsOnDay = (day) => {
        const sum = {
          inputTokens: 0, cacheHitTokens: 0, outputTokens: 0,
          modelRequests: 0, toolCalls: 0, cost: 0, costUsd: 0, costCny: 0, unpriced: 0,
        };
        for (const row of rows) {
          // A chat already carries its members' usage, so they are not counted twice.
          if (row.grouped === true) continue;
          const daily = (row.days ?? []).find((entry) => entry.day === day);
          sum.cost += row.costToday ?? 0;
          sum.costUsd += row.costTodayUsd ?? 0;
          sum.costCny += row.costTodayCny ?? 0;
          if (daily === undefined) continue;
          const hit = daily.peak.hit + daily.off.hit;
          const miss = daily.peak.miss + daily.off.miss;
          sum.cacheHitTokens += hit;
          sum.inputTokens += hit + miss;
          sum.outputTokens += daily.peak.out + daily.off.out;
          sum.modelRequests += daily.modelRequests;
          sum.toolCalls += daily.toolCalls;
        }
        return sum;
      };

      /** Total everything, including sub-agents. */
      const totalsAll = () => {
        const sum = {
          inputTokens: 0, cacheHitTokens: 0, outputTokens: 0,
          modelRequests: 0, toolCalls: 0, cost: 0, costUsd: 0, costCny: 0, unpriced: 0,
        };
        for (const row of rows) {
          // A chat already carries its members' usage, so they are not counted twice.
          if (row.grouped === true) continue;
          sum.inputTokens += row.inputTokens ?? 0;
          sum.cacheHitTokens += row.cacheHitTokens ?? 0;
          sum.outputTokens += row.outputTokens ?? 0;
          sum.modelRequests += row.modelRequests ?? 0;
          sum.toolCalls += row.toolCalls ?? 0;
          sum.cost += row.cost ?? 0;
          sum.costUsd += row.costUsd ?? 0;
          sum.costCny += row.costCny ?? 0;
          sum.unpriced += row.unpricedTokens ?? 0;
        }
        return sum;
      };

      /** Cost and count of one Session's direct sub-agents. */
      const childRollup = (row) => {
        let cost = 0;
        let costUsd = 0;
        let costCny = 0;
        const ids = row.children ?? [];
        for (const id of ids) {
          const child = byId.get(id);
          cost += child?.cost ?? 0;
          costUsd += child?.costUsd ?? 0;
          costCny += child?.costCny ?? 0;
        }
        return { count: ids.length, cost, costUsd, costCny };
      };

      /**
       * The value a column orders by, matching what that column shows.
       * @param {object} row - Session or chat row.
       * @returns {string|number} comparable value.
       */
      const sortValue = React.useCallback((row) => {
        switch (sort.key) {
          case 'name': return String(row.title ?? row.id ?? '').toLocaleLowerCase('ru');
          case 'model': return compactModel(leadingModel(row)).toLocaleLowerCase('ru');
          // Sessions of one folder sort together wherever the column is read.
          case 'folder': return String(row.folder ?? '').toLocaleLowerCase('ru');
          case 'input': return row.inputTokens ?? 0;
          case 'output': return row.outputTokens ?? 0;
          case 'requests': return row.modelRequests ?? 0;
          case 'tools': return row.toolCalls ?? 0;
          // Money is compared in the currency the panel is showing, so the
          // order matches the numbers the user is reading.
          case 'cost': return currency === 'usd'
            ? (row.costUsd ?? 0)
            : currency === 'cny' ? (row.costCny ?? 0) : (row.cost ?? 0);
          case 'activity': return row.lastActivity ?? row.createdAt ?? 0;
          // The first date label says "created", so it sorts on that date.
          default: return row.createdAt ?? 0;
        }
      }, [currency, sort.key]);

      /** Compare two rows in the chosen order. */
      const compareRows = React.useCallback((left, right) => {
        if (left === undefined || right === undefined) return 0;
        const a = sortValue(left);
        const b = sortValue(right);
        const direction = sort.dir === 'asc' ? 1 : -1;
        if (typeof a === 'string' || typeof b === 'string') {
          const result = String(a).localeCompare(String(b), 'ru');
          if (result !== 0) return result * direction;
        } else if (a !== b) {
          return (a < b ? -1 : 1) * direction;
        }
        // Within one model the biggest user comes first: "usage of a model" is
        // what this column is asked about, not just its name.
        if (sort.key === 'model') {
          const usage = (right.inputTokens ?? 0) - (left.inputTokens ?? 0);
          if (usage !== 0) return usage;
        }
        // Equal values fall back to the newest first, so two refreshes cannot
        // swap two rows the user is looking at.
        const leftTime = left.lastActivity ?? left.createdAt ?? 0;
        const rightTime = right.lastActivity ?? right.createdAt ?? 0;
        if (leftTime !== rightTime) return rightTime - leftTime;
        return String(left.id ?? '').localeCompare(String(right.id ?? ''));
      }, [sort.dir, sortValue]);

      /**
       * Children in the chosen order.
       *
       * A chat's requests are named by time rather than by a title, so they stay
       * in time order whatever the table is ordered by.
       * @param {object} row - the parent row.
       * @returns {Array<string>} child ids, ordered.
       */
      const orderedChildren = (row) => {
        const ids = (row.children ?? []).filter((id) => byId.has(id));
        if (row.chat === true) {
          ids.sort((left, right) => {
            const a = byId.get(left);
            const b = byId.get(right);
            return (b?.lastActivity ?? b?.createdAt ?? 0) - (a?.lastActivity ?? a?.createdAt ?? 0);
          });
        } else {
          ids.sort((left, right) => compareRows(byId.get(left), byId.get(right)));
        }
        return ids;
      };

      /** Top-level rows in the chosen order. */
      const orderedTop = (state.topLevel ?? [])
        .filter((id) => byId.has(id))
        .sort((left, right) => compareRows(byId.get(left), byId.get(right)));

      /**
       * One table row, optionally nested.
       * @param {object} row - Session row.
       * @param {number} depth - nesting level, 0 for a top-level Session.
       */
      /**
       * Sum every descendant's counters, so a folded row states its whole tree.
       * @param {object} row - the parent row.
       * @returns {object} added input, output, requests, tools, and cost.
       */
      const descendantsOf = (row) => {
        const total = {
          inputTokens: 0, outputTokens: 0, modelRequests: 0, toolCalls: 0,
          cost: 0, costUsd: 0, costCny: 0, unpriced: 0,
          costReal: 0, costRealUsd: 0, costRealCny: 0,
        };
        const walk = (ids) => {
          for (const id of ids ?? []) {
            const child = byId.get(id);
            if (child === undefined) continue;
            total.inputTokens += child.inputTokens ?? 0;
            total.outputTokens += child.outputTokens ?? 0;
            total.modelRequests += child.modelRequests ?? 0;
            total.toolCalls += child.toolCalls ?? 0;
            total.cost += child.cost ?? 0;
            total.costUsd += child.costUsd ?? 0;
            total.costCny += child.costCny ?? 0;
            total.unpriced += child.unpricedTokens ?? 0;
            total.costReal += child.costReal ?? child.cost ?? 0;
            total.costRealUsd += child.costRealUsd ?? child.costUsd ?? 0;
            total.costRealCny += child.costRealCny ?? child.costCny ?? 0;
            walk(child.children);
          }
        };
        walk(row.children);
        return total;
      };

      const sessionRow = (row, depth) => {
        const kids = childRollup(row);
        const isOpen = expanded[row.id] === true;
        const isChat = row.chat === true;
        // Folded, a row states its whole tree; unfolded it states only itself and
        // the children carry their own lines.
        const own = {
          inputTokens: row.inputTokens ?? 0,
          outputTokens: row.outputTokens ?? 0,
          modelRequests: row.modelRequests ?? 0,
          toolCalls: row.toolCalls ?? 0,
          cost: row.cost ?? 0,
          costUsd: row.costUsd ?? 0,
          costCny: row.costCny ?? 0,
          unpriced: row.unpricedTokens ?? 0,
          costReal: row.costReal ?? row.cost ?? 0,
          costRealUsd: row.costRealUsd ?? row.costUsd ?? 0,
          costRealCny: row.costRealCny ?? row.costCny ?? 0,
        };
        const folded = isChat !== true && isOpen !== true ? descendantsOf(row) : null;
        const shown = folded === null ? own : {
          inputTokens: own.inputTokens + folded.inputTokens,
          outputTokens: own.outputTokens + folded.outputTokens,
          modelRequests: own.modelRequests + folded.modelRequests,
          toolCalls: own.toolCalls + folded.toolCalls,
          cost: own.cost + folded.cost,
          costUsd: own.costUsd + folded.costUsd,
          costCny: own.costCny + folded.costCny,
          unpriced: own.unpriced + folded.unpriced,
          costReal: own.costReal + folded.costReal,
          costRealUsd: own.costRealUsd + folded.costRealUsd,
          costRealCny: own.costRealCny + folded.costRealCny,
        };
        // A chat member is one request of its chat, so it has no name of its own.
        const title = row.grouped === true
          ? t('requestLabel')
          : (row.title ?? (row.empty === true ? t('emptySession') : row.id));
        const tags = [];
        if (row.subagent === true) tags.push(h('span', { className: 'exp-tag', key: 'sub' }, t('subagent')));
        // A Session continued from another one carries its messages but not its
        // bill: the parent already paid for the requests in the prefix.
        if ((row.inheritedEvents ?? 0) > 0) {
          tags.push(h('span', {
            className: 'exp-tag exp-tag-edited',
            key: 'fork',
            title: t('forkHint'),
          }, t('forkTag')));
        }
        if (isChat) tags.push(h('span', { className: 'exp-tag exp-tag-edited', key: 'chat' }, t('chatTag')));
        if (row.live) tags.push(h('span', { className: 'exp-tag exp-tag-live', key: 'live' }, t('live')));
        if (row.createdAtEdited || row.lastActivityEdited) {
          tags.push(h('span', { className: 'exp-tag exp-tag-edited', key: 'ed' }, t('edited')));
        }
        // One model needs no breakdown: the model column and the token columns
        // already state it. Several models do, so each one's share is visible.
        const buckets = row.byModel ?? [];
        const chips = buckets.length < 2 ? [] : buckets.slice(0, 4).map((bucket) => {
          const children = [
            h('span', { key: 'n' }, shortModel(bucket.model)),
            h('span', { className: 'exp-chip-sep', key: 's1' }, ' · '),
            h('span', { key: 't', title: pagesLabel(bucket.inputTokens, t) }, formatTokens(bucket.inputTokens)),
          ];
          // A Session that ran several models shows what each one cost, so the
          // share of the bill is visible without opening anything.
          if ((bucket.cost ?? 0) > 0 || (bucket.costUsd ?? 0) > 0) {
            children.push(h('span', { className: 'exp-chip-sep', key: 's2' }, ' · '));
            children.push(h('span', { className: 'exp-chip-cost', key: 'c' },
              money(bucket.cost, bucket.costUsd, bucket.costCny, currency)));
          }
          return h('span', { className: 'exp-model-chip', key: bucket.model }, ...children);
        });
        const cells = [];

        // Name cell: title, tags, id, model chips, and the sub-agent toggle.
        const nameChildren = [
          h('div', { className: 'exp-name-title', key: 'title' },
            depth > 0 ? h('span', { className: 'exp-child-rail' }, '└') : null,
            h('button', {
              type: 'button',
              className: isChat ? 'exp-name-link exp-chat-title' : 'exp-name-link',
              title: row.empty === true ? t('emptyHint') : t('historyTitle'),
              onClick: () => openSessionHistory(row.id),
            }, title),
            ...tags),
        ];
        // A chat has no id of its own: the row is an aggregate, not a Session.
        // The folder says where the Session ran, which is what a person files by;
        // the raw id is only needed when nothing else tells two rows apart.
        if (isChat !== true) {
          const folder = folderName(row.folder ?? '');
          nameChildren.push(h('div', {
            className: 'exp-name-folder',
            key: 'folder',
            title: folder === '' ? t('noFolder') : String(row.folder),
          }, folder === '' ? t('noFolder') : folder));
          if (row.title == null) nameChildren.push(h('div', { className: 'exp-name-id', key: 'id' }, row.id));
        }
        if (chips.length > 0) nameChildren.push(h('div', { className: 'exp-models', key: 'chips' }, ...chips));
        if (kids.count > 0) {
          nameChildren.push(h('div', { className: 'exp-models', key: 'kids' },
            h('button', {
              type: 'button', className: 'exp-toggle',
              onClick: () => setExpanded((previous) => ({ ...previous, [row.id]: !isOpen })),
              'aria-expanded': isOpen,
            },
            h('span', { className: 'exp-chevron' }, isOpen ? '▾' : '▸'),
            h('span', null, isChat
              ? `${kids.count} ${plural(kids.count, t('requestOne'), t('requestFew'), t('requestMany'))}`
              : `${kids.count} ${plural(kids.count, t('subagentOne'), t('subagentFew'), t('subagentMany'))}`),
            h('span', { className: 'exp-sub-cost' }, money(kids.cost, kids.costUsd, kids.costCny, currency)))));
        }
        cells.push(h('td', { className: 'exp-name', key: 'name' }, ...nameChildren));

        // Date cell: the two dates, plus an inline editor when open.
        const createdShown = formatDate(row.createdAt);
        const activityShown = formatDate(row.lastActivity ?? row.createdAt);
        cells.push(h('td', { key: 'date' },
          editing === row.id
            ? h(DateEditor, {
              row,
              t,
              onSave: (dates) => saveDates(row, dates),
              onReset: () => resetDates(row),
              onCancel: () => setEditing(null),
            })
            : h('div', { className: 'exp-date-edit' },
              h('div', { className: 'exp-muted', title: t('date') }, createdShown),
              h('div', { className: 'exp-muted', title: t('lastActivity') }, activityShown),
              h('button', {
                type: 'button', className: 'exp-btn exp-btn-sm',
                onClick: () => setEditing(row.id),
                title: t('editDates'),
                style: { alignSelf: 'flex-start' },
              }, '✎'))));

        // Model cell: the model the row leans on, and how many others it also ran.
        const leading = leadingModel(row);
        // Operator chip: only for accounts the user actually tracks, so an
        // untracked provider does not repeat its id on every row.
        const operators = (row.accounts ?? []).filter((entry) => entry.configured === true);
        const operatorChip = operators.length === 0 ? null : h('span', {
          className: 'exp-model-chip exp-model-chip-acc',
          title: operators
            .map((entry) => `${entry.title ?? entry.id}: ${Math.round((entry.share ?? 0) * 100)}%`)
            .join(', '),
        }, operators[0].title ?? operators[0].id);
        if (leading === '') {
          cells.push(h('td', { className: 'exp-model-col', key: 'model' }, operatorChip ?? '—'));
        } else {
          const rest = (row.byModel ?? []).length - 1;
          cells.push(h('td', { className: 'exp-model-col', key: 'model' },
            h('span', {
              title: (row.byModel ?? []).map((bucket) => shortModel(bucket.model)).join(', '),
            }, `${compactModel(leading)}${rest > 0 ? ` +${rest}` : ''}`),
            operatorChip));
        }

        cells.push(h('td', { className: 'exp-num', key: 'in' }, h(TokenCount, { value: shown.inputTokens })));
        cells.push(h('td', { className: 'exp-num', key: 'out' }, h(TokenCount, { value: shown.outputTokens })));
        cells.push(h('td', { className: 'exp-num', key: 'req' }, formatInt(shown.modelRequests)));
        cells.push(h('td', { className: 'exp-num', key: 'tool' }, formatInt(shown.toolCalls)));
        // A subscription bills a fee, not a price per million: when the account's
        // deal makes the wallet part differ from the list part, the wallet wins as
        // the headline and the list price stays visible underneath.
        const walletDiffers = Math.abs(shown.costRealUsd - shown.costUsd) > 0.0005;
        cells.push(h('td', { className: 'exp-num exp-cost', key: 'cost' },
          shown.cost > 0 || shown.costUsd > 0
            ? h('span', {
              className: 'exp-cost-pair',
              title: walletDiffers ? `${t('listPrice')}: ${money(shown.cost, shown.costUsd, shown.costCny, currency)}` : undefined,
            },
            money(shown.costReal, shown.costRealUsd, shown.costRealCny, currency),
            walletDiffers
              ? h('span', { className: 'exp-cost-list' }, money(shown.cost, shown.costUsd, shown.costCny, currency))
              : null)
            : (shown.unpriced > 0 ? '—' : money(0, 0, 0, currency))));

        return h('tr', { key: row.id, className: depth > 0 ? 'exp-child' : undefined }, ...cells);
      };

      /** Flatten a subtree into rows, honouring the order and what is unfolded. */
      const treeRows = (ids) => {
        const out = [];
        const walk = (id, depth) => {
          const row = byId.get(id);
          if (row === undefined) return;
          // An empty Session spent nothing, so a cost report hides it by default.
          if (row.empty === true && showEmpty !== true) return;
          out.push({ row, depth });
          if (expanded[row.id] !== true) return;
          for (const childId of orderedChildren(row)) walk(childId, depth + 1);
        };
        for (const id of ids) walk(id, 0);
        return out;
      };

      /*
       * Folders: a working directory is how a person files work, so the table can
       * answer "what did this project cost" without reading paths row by row.
       * A folder's money is every row inside it, sub-agents included.
       */
      const folderGroups = (() => {
        const groups = new Map();
        for (const id of orderedTop) {
          const row = byId.get(id);
          if (row === undefined) continue;
          const key = row.folder ?? '';
          const group = groups.get(key) ?? {
            key,
            name: key === '' ? t('noFolder') : folderName(key),
            rows: [],
            cost: 0, costUsd: 0, costCny: 0,
            sessions: 0,
          };
          group.rows.push(row);
          groups.set(key, group);
        }
        for (const row of rows) {
          // A chat member is already counted in its chat row.
          if (row.grouped === true) continue;
          const group = groups.get(row.folder ?? '');
          if (group === undefined) continue;
          group.cost += row.costReal ?? row.cost ?? 0;
          group.costUsd += row.costRealUsd ?? row.costUsd ?? 0;
          group.costCny += row.costRealCny ?? row.costCny ?? 0;
          if (row.empty !== true) group.sessions += 1;
        }
        const list = [...groups.values()];
        if (sort.key === 'folder') {
          // The column states the folder, so the heading order follows it too.
          list.sort((left, right) => (sort.dir === 'asc' ? 1 : -1) * left.name.localeCompare(right.name, 'ru'));
        } else {
          list.sort((left, right) => right.costUsd - left.costUsd);
        }
        return list;
      })();

      /** One folder heading, carrying the spend of everything inside it. */
      const folderHeading = (group) => {
        const closed = closedFolders[group.key] === true;
        return h('tr', { key: 'folder:' + group.key, className: 'exp-folder-row' },
          h('td', { colSpan: 8 },
            h('button', {
              type: 'button',
              className: 'exp-folder-btn',
              onClick: () => setClosedFolders((previous) => ({
                ...previous,
                [group.key]: previous[group.key] !== true,
              })),
              'aria-expanded': closed !== true,
            },
            h('span', { className: 'exp-chevron' }, closed ? '▸' : '▾'),
            h('span', { className: 'exp-folder-name', title: group.key === '' ? t('noFolder') : group.key }, group.name),
            h('span', { className: 'exp-hint' },
              `${group.sessions} ${plural(group.sessions, t('sessOne'), t('sessFew'), t('sessMany'))}`),
            h('span', { className: 'exp-folder-sum' },
              group.costUsd === 0 ? '—' : money(group.cost, group.costUsd, group.costCny, currency)))));
      };

      /** One sortable heading: states the current direction, flips it when clicked. */
      const sortHeading = (key, label) => h('button', {
        type: 'button',
        className: sort.key === key ? 'exp-sort exp-sort-on' : 'exp-sort',
        onClick: () => toggleSort(key),
        title: t('sortHint'),
      },
      h('span', null, label),
      sort.key === key ? h('span', { className: 'exp-sort-arrow' }, sort.dir === 'asc' ? '↑' : '↓') : null);

      const sessionsBody = rows.length === 0
        ? h('div', { className: 'exp-empty' },
          state.status === 'loading' ? t('loading') : t('empty'))
        : h('table', { className: 'exp-table' },
          h('thead', null, h('tr', null,
            h('th', { className: 'exp-name' }, h('div', { className: 'exp-sort-pair' },
              sortHeading('name', t('session')),
              sortHeading('folder', t('folder')))),
            // The date cell shows two dates, so its header offers both orders.
            h('th', null, h('div', { className: 'exp-sort-pair' },
              sortHeading('date', t('date')),
              sortHeading('activity', t('lastActivity')))),
            h('th', null, sortHeading('model', t('model'))),
            h('th', { className: 'exp-num' }, sortHeading('input', t('inputTokens'))),
            h('th', { className: 'exp-num' }, sortHeading('output', t('outputTokens'))),
            h('th', { className: 'exp-num' }, sortHeading('requests', t('modelRequests'))),
            h('th', { className: 'exp-num' }, sortHeading('tools', t('toolCalls'))),
            h('th', { className: 'exp-num' }, sortHeading('cost', t('cost'))))),
          h('tbody', null,
            folderMode === 'folder'
              ? folderGroups.flatMap((group) => [
                folderHeading(group),
                ...(closedFolders[group.key] === true
                  ? []
                  : treeRows(group.rows.map((entry) => entry.id)).map(({ row, depth }) => sessionRow(row, depth))),
              ])
              : treeRows(orderedTop).map(({ row, depth }) => sessionRow(row, depth))));

      /*
       * Rates are folded by the account that bills them: a subscription is the
       * thing a person reasons about, and a flat list of fifteen model ids says
       * nothing about where the money went. A group opens on click, and its
       * spend is the share of the table that account actually paid for.
       */
      const modelDeal = new Map();
      for (const row of rows) {
        for (const bucket of row.byModel ?? []) {
          const mult = Number(bucket.dealMultiplier);
          if (Number.isFinite(mult) && mult > 0) modelDeal.set(bucket.model, mult);
        }
      }
      const rateGroups = (() => {
        const titles = new Map();
        for (const row of rows) {
          for (const entry of row.accounts ?? []) {
            if (entry.id !== undefined) titles.set(entry.id, entry.title ?? entry.id);
          }
        }
        const groups = new Map();
        for (const model of rateModels) {
          const id = accountIdOfModel(model);
          const group = groups.get(id) ?? { id, title: titles.get(id) ?? id, models: [], cost: 0, costUsd: 0, costCny: 0, requests: 0 };
          group.models.push(model);
          groups.set(id, group);
        }
        for (const row of rows) {
          if (row.grouped === true) continue;
          for (const bucket of row.byModel ?? []) {
            const group = groups.get(accountIdOfModel(bucket.model));
            if (group === undefined) continue;
            group.cost += bucket.costReal ?? bucket.cost ?? 0;
            group.costUsd += bucket.costRealUsd ?? bucket.costUsd ?? 0;
            group.costCny += bucket.costRealCny ?? bucket.costCny ?? 0;
            group.requests += bucket.requests ?? 0;
          }
        }
        return [...groups.values()].sort((left, right) => right.costUsd - left.costUsd);
      })();

      /** One folded account: its title, weight, and — when open — its models. */
      const rateGroup = (group) => {
        const open = rateOpen[group.id] === true;
        return h('div', { key: group.id, className: 'exp-rate-group' },
          h('button', {
            type: 'button',
            className: open ? 'exp-rate-head exp-rate-head-on' : 'exp-rate-head',
            onClick: () => setRateOpen((prev) => ({ ...prev, [group.id]: prev[group.id] !== true })),
            'aria-expanded': open,
          },
          h('span', { className: 'exp-caret' }, open ? '▾' : '▸'),
          h('span', { className: 'exp-rate-name' }, group.title),
          h('span', { className: 'exp-hint' },
            `${group.models.length} ${plural(group.models.length, t('modelOne'), t('modelFew'), t('modelMany'))}`
            + (group.requests === 0 ? '' : ` · ${group.requests}`)),
          h('span', { className: 'exp-rate-sum' },
            group.costUsd === 0 ? '—' : money(group.cost, group.costUsd, group.costCny, currency))),
          open ? h('table', { className: 'exp-table exp-rate-table' },
            h('thead', null, h('tr', null,
              h('th', null, t('model')),
              h('th', null, t('source')),
              h('th', { className: 'exp-num' }, t('priceHit')),
              h('th', { className: 'exp-num' }, t('priceMiss')),
              h('th', { className: 'exp-num' }, t('priceOut')),
              h('th', null, ''))),
            h('tbody', null,
              group.models.map((model) => h(RateRow, {
                key: model,
                model,
                label: shortModel(model),
                dealMult: modelDeal.get(model) ?? 0,
                rate: draft.manual[model],
                auto: state.effective?.[model],
                t,
                onChange: changeRate,
                onRemove: removeRate,
              })))) : null);
      };

      const ratesBody = rateModels.length === 0
        ? h('div', { className: 'exp-empty' }, t('noRate'))
        : h('div', { className: 'exp-rate-groups' }, rateGroups.map(rateGroup));

      const subagentCount = rows.filter((row) => row.subagent).length;
      const chatCount = rows.filter((row) => row.chat === true).length;
      const emptyCount = rows.filter((row) => row.empty === true).length;
      // A chat is one conversation and its members are not separate Sessions.
      const visibleCount = rows.filter((row) => row.empty !== true && row.grouped !== true && row.chat !== true).length;
      const fxDays = Object.keys(tariff.fx ?? {}).length;
      // The rate is per day, so show the span it covered rather than one number.
      const fxValues = Object.values(tariff.fx ?? {}).filter((value) => Number.isFinite(value) && value > 0);
      const fxMin = fxValues.length === 0 ? 0 : Math.min(...fxValues);
      const fxMax = fxValues.length === 0 ? 0 : Math.max(...fxValues);
      const fxPinned = tariff.fxToday?.source === 'pinned' ? tariff.fxToday.rate : 0;
      const fxLabel = fxPinned > 0
        ? `${fxPinned.toFixed(2)} ₽ · ${t('fxPinned')}`
        : (fxValues.length === 0
          ? '—'
          : (Math.abs(fxMax - fxMin) < 0.005
            ? `${fxMax.toFixed(2)} ₽`
            : `${fxMin.toFixed(2)} – ${fxMax.toFixed(2)} ₽`));
      const fxLines = Object.entries(tariff.fx ?? {})
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([day, value]) => `${day}: ${Number(value).toFixed(4)} ₽`)
        .join('\n');

      return h('div', { className: 'exp-page' },
        h(TabsBar),
        h('div', { className: 'exp-head' },
          h('div', { className: 'exp-title' }, t('title')),
          h('div', { className: 'exp-sub' }, t('subtitle')),
          h('div', { className: 'exp-actions' },
            h('div', { className: 'exp-switch', role: 'group', 'aria-label': t('currency') },
              h('button', {
                type: 'button',
                className: currency === 'rub' ? 'exp-switch-on' : 'exp-switch-off',
                onClick: () => setCurrency('rub'),
                'aria-pressed': currency === 'rub',
              }, '₽'),
              h('button', {
                type: 'button',
                className: currency === 'usd' ? 'exp-switch-on' : 'exp-switch-off',
                onClick: () => setCurrency('usd'),
                'aria-pressed': currency === 'usd',
              }, '$'),
              h('button', {
                type: 'button',
                className: currency === 'cny' ? 'exp-switch-on' : 'exp-switch-off',
                onClick: () => setCurrency('cny'),
                'aria-pressed': currency === 'cny',
              }, '¥')),
            h('button', {
              type: 'button', className: 'exp-btn',
              onClick: () => { void pull(); },
              disabled: pullState === 'loading',
            }, pullState === 'loading' ? t('refreshing') : t('refreshPrices')),
            h('button', {
              type: 'button', className: 'exp-btn',
              onClick: () => { void load(); },
              disabled: state.status === 'loading',
            }, state.status === 'loading' ? t('loading') : t('refresh')))),
        state.status === 'error'
          ? h('div', { className: 'exp-error' }, `${t('error')}: ${state.error ?? ''}`)
          : null,
        // Numbers from the previous visit are on screen until the fresh fold
        // arrives; saying so is cheaper than a spinner over the whole table.
        state.stale === true
          ? h('div', { className: 'exp-hint', style: { marginTop: -6, marginBottom: 8 } }, t('updatingNumbers'))
          : null,
        note !== '' ? h('div', { className: 'exp-note' }, note) : null,
        h('div', { className: 'exp-cards' },
          h(Card, { key: 'today', name: t('today'), totals: totalsOnDay(todayKey), t, currency }),
          h(Card, { key: 'all', name: t('allTime'), totals: totalsAll(), t, currency })),

        h('div', { className: 'exp-section' },
          h('div', { className: 'exp-section-head' },
            h('div', { className: 'exp-section-title' }, t('tariffTitle')),
            h('span', { className: 'exp-hint' }, t('tariffHint')),
            h('div', { className: 'exp-actions' },
              h('div', { className: 'exp-fx' },
                h('span', null, `${t('fx')}:`),
                h('span', {
                  className: tariff.fxToday?.source === 'pinned' ? 'exp-tag exp-tag-edited' : 'exp-model-chip',
                  title: fxLines,
                }, fxLabel),
                h('input', {
                  className: 'exp-input',
                  style: { width: 78 },
                  type: 'number', min: '0', step: '0.01',
                  placeholder: tariff.fxToday?.source === 'pinned'
                    ? String(tariff.fxToday.rate)
                    : t('fxPinPlaceholder'),
                  value: fxDraft,
                  onChange: (event) => setFxDraft(event.target.value),
                  onKeyDown: (event) => { if (event.key === 'Enter') void pinFx('today'); },
                }),
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm',
                  onClick: () => { void pinFx('today'); },
                  disabled: fxState === 'saving' || (Number.parseFloat(fxDraft) || 0) <= 0,
                  title: t('fxPinHint'),
                }, fxState === 'saving' ? t('saving') : t('fxPin')),
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm',
                  onClick: () => { void pinFx('all'); },
                  disabled: fxState === 'saving' || (Number.parseFloat(fxDraft) || 0) <= 0,
                  title: t('fxPinAllHint'),
                }, t('fxPinAll')),
                tariff.fxToday?.source === 'pinned'
                  ? h('button', {
                    type: 'button', className: 'exp-btn exp-btn-sm',
                    onClick: () => { void pinFx('reset'); },
                    disabled: fxState === 'saving',
                    title: t('fxResetHint'),
                  }, t('resetFx'))
                  : null,
                h('span', { className: 'exp-hint' }, `${fxDays} ${t('daysShort')}`)),
              h('input', {
                className: 'exp-input',
                style: { width: 190 },
                placeholder: t('modelPlaceholder'),
                list: 'exp-model-options',
                value: newModel,
                onChange: (event) => setNewModel(event.target.value),
                onKeyDown: (event) => { if (event.key === 'Enter') addRate(); },
              }),
              h('datalist', { id: 'exp-model-options' },
                (state.models ?? []).map((model) => h('option', { key: model, value: model }))),
              h('button', {
                type: 'button', className: 'exp-btn exp-btn-sm',
                onClick: addRate,
                disabled: newModel.trim().length === 0,
              }, t('addModel')),
              h('button', {
                type: 'button', className: 'exp-btn exp-btn-primary',
                onClick: () => { void save(); },
                disabled: saveState === 'saving',
              }, saveState === 'saving' ? t('saving') : saveState === 'saved' ? t('saved') : t('save')))),
          h('div', { className: 'exp-hint', style: { margin: '-4px 0 8px' } },
            `${t('fxPin')} — ${t('fxPinHint')} · ${t('fxPinAll')} — ${t('fxPinAllHint')}`),
          h('div', { className: 'exp-wrap' }, ratesBody)),

        h('div', { className: 'exp-section' },
          h('div', { className: 'exp-section-head' },
            h('div', { className: 'exp-section-title' }, t('sessionsTitle')),
            h('span', { className: 'exp-hint' },
              `${visibleCount}`
              + (chatCount === 0 ? '' : ` · ${chatCount} ${plural(chatCount, t('chatOne'), t('chatFew'), t('chatMany'))}`)
              + (subagentCount === 0 ? '' : ` · ${subagentCount} ${t('subagents')}`)),
            // Empty Sessions are listed only on request: they spent nothing.
            h('div', { className: 'exp-actions' },
              h('div', { className: 'exp-switch', role: 'group', 'aria-label': t('folder') },
                h('button', {
                  type: 'button',
                  className: folderMode === 'all' ? 'exp-switch-on' : 'exp-switch-off',
                  onClick: () => setFolderMode('all'),
                  'aria-pressed': folderMode === 'all',
                  title: t('folderHint'),
                }, t('folderFlat')),
                h('button', {
                  type: 'button',
                  className: folderMode === 'folder' ? 'exp-switch-on' : 'exp-switch-off',
                  onClick: () => setFolderMode('folder'),
                  'aria-pressed': folderMode === 'folder',
                  title: t('folderHint'),
                }, t('folderGrouped'))),
              emptyCount === 0 ? null : h('button', {
                type: 'button',
                className: 'exp-toggle',
                onClick: () => setShowEmpty((previous) => !previous),
                'aria-expanded': showEmpty,
              },
              h('span', { className: 'exp-chevron' }, showEmpty ? '▾' : '▸'),
              h('span', null, `${showEmpty ? t('hideEmpty') : t('showEmpty')}: ${emptyCount}`)))),
          h('div', { className: 'exp-wrap' }, sessionsBody)));
    }

    /**
     * The money this chat has spent, shown in the composer's usage receipt.
     *
     * It sits beside the shipped token and cache counters, so the receipt states
     * money as well as tokens. The figure is the whole tree: the chat plus every
     * sub-agent it spawned, because that is what the conversation on screen has
     * spent. The Host answers from its fold cache, so polling this costs one
     * cheap projection read. A click opens the same chat under statistics.
     * @param {{ sessionId?: string }} props - the slot passes the current Session.
     */
    function SessionCostDock({ sessionId }) {
      const t = React.useContext(LocaleContext);
      const [currency] = useCurrency();
      const [row, setRow] = React.useState(null);
      const [rollup, setRollup] = React.useState(null);
      React.useEffect(() => {
        if (typeof sessionId !== 'string' || sessionId.length === 0) return undefined;
        let alive = true;
        const tick = async () => {
          try {
            const response = await fetch(`${API}/session?id=${encodeURIComponent(sessionId)}`, {
              headers: { accept: 'application/json' },
            });
            if (!response.ok) return;
            const payload = await response.json();
            if (!alive || payload?.found !== true) return;
            setRow(payload.row);
            setRollup(payload.rollup ?? null);
          } catch {
            // A receipt that cannot be priced simply stays absent.
          }
        };
        void tick();
        const timer = window.setInterval(() => { void tick(); }, REFRESH_MS);
        return () => {
          alive = false;
          window.clearInterval(timer);
        };
      }, [sessionId]);
      if (row === null) return null;
      const total = rollup?.total ?? row;
      if ((total.cost ?? 0) <= 0 && (total.costUsd ?? 0) <= 0) return null;
      const agents = rollup === null ? 0 : Number(rollup.subagents) || 0;
      /** Everything the tooltip says: the split, then the way out. */
      const lines = [];
      if (agents > 0) {
        lines.push(`${t('dockChat')}: ${money(rollup.chat.cost, rollup.chat.costUsd, rollup.chat.costCny, currency)}`);
        lines.push(`${t('dockAgents')} (${agents}): ${money(rollup.agents.cost, rollup.agents.costUsd, rollup.agents.costCny, currency)}`);
        lines.push(`${t('dockTotal')}: ${money(total.cost, total.costUsd, total.costCny, currency)}`);
      } else {
        for (const bucket of (row.byModel ?? []).filter((item) => (item.cost ?? 0) > 0 || (item.costUsd ?? 0) > 0)) {
          lines.push(`${shortModel(bucket.model)}: ${money(bucket.cost, bucket.costUsd, bucket.costCny, currency)}`);
        }
      }
      lines.push(t('dockOpen'));
      return h('button', {
        type: 'button',
        className: 'exp-dock',
        title: lines.join('\n'),
        onClick: () => openSessionHistory(sessionId),
      },
      h('span', null, t('approx')),
      h('b', null, money(total.cost, total.costUsd, total.costCny, currency)),
      agents > 0
        ? h('span', { className: 'exp-dock-extra' },
          `· +${agents} ${plural(agents, t('subagentOne'), t('subagentFew'), t('subagentMany'))}`)
        : null);
    }

    /** How long a Turn price stays fresh before its chip asks again. */
    const TURN_TTL_MS = 30000;
    /** Session id to its Turn prices: `{ at, data, promise }`. */
    const turnStates = new Map();
    /** Session id to the chips waiting for its prices. */
    const turnListeners = new Map();

    /**
     * The last Turn prices a Session shipped, if any.
     * @param {string} sessionId - Session id.
     * @returns {object|null} the payload, or null before the first answer.
     */
    function turnSnapshot(sessionId) {
      const state = turnStates.get(sessionId);
      return state === undefined || state.data === null ? null : state.data;
    }

    /**
     * Tell every chip of one Session that its prices arrived.
     * @param {string} sessionId - Session id.
     * @param {object|null} data - the payload.
     * @returns {void}
     */
    function notifyTurns(sessionId, data) {
      const listeners = turnListeners.get(sessionId);
      if (listeners === undefined) return;
      for (const listener of [...listeners]) listener(data);
    }

    /**
     * Fetch one Session's Turn prices, sharing the request between its chips.
     * @param {string} sessionId - Session id.
     * @returns {void}
     */
    function loadTurns(sessionId) {
      if (typeof sessionId !== 'string' || sessionId.length === 0) return;
      const now = Date.now();
      const state = turnStates.get(sessionId);
      if (state !== undefined && (state.promise !== null || now - state.at < TURN_TTL_MS)) return;
      const promise = fetch(`${API}/turns?id=${encodeURIComponent(sessionId)}`, {
        headers: { accept: 'application/json' },
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((payload) => {
          turnStates.set(sessionId, { at: Date.now(), data: payload, promise: null });
          notifyTurns(sessionId, payload);
        })
        .catch(() => {
          const current = turnStates.get(sessionId);
          if (current !== undefined) turnStates.set(sessionId, { ...current, promise: null });
        });
      turnStates.set(sessionId, { at: now, data: state === undefined ? null : state.data, promise });
    }

    /**
     * Subscribe one chip to its Session's Turn prices.
     * @param {string} sessionId - Session id.
     * @returns {object|null} the payload, or null while unknown.
     */
    function useTurnCosts(sessionId) {
      const [data, setData] = React.useState(() => turnSnapshot(sessionId));
      React.useEffect(() => {
        if (typeof sessionId !== 'string' || sessionId.length === 0) return undefined;
        let listeners = turnListeners.get(sessionId);
        if (listeners === undefined) {
          listeners = new Set();
          turnListeners.set(sessionId, listeners);
        }
        const listener = (next) => setData(next);
        listeners.add(listener);
        setData(turnSnapshot(sessionId));
        loadTurns(sessionId);
        const timer = window.setInterval(() => loadTurns(sessionId), REFRESH_MS);
        return () => {
          listeners.delete(listener);
          window.clearInterval(timer);
        };
      }, [sessionId]);
      return data;
    }

    /**
     * The Turn number inside the slot's `TurnLocation`.
     * @param {unknown} turn - the slot's Turn.
     * @returns {number|null} the number, or null when the shape is unknown.
     */
    function turnNumberOf(turn) {
      if (typeof turn === 'number') return turn;
      if (turn === null || typeof turn !== 'object') return null;
      for (const key of ['turn', 'index', 'number', 'seq']) {
        if (typeof turn[key] === 'number') return turn[key];
      }
      return null;
    }

    /**
     * What one exchange cost, right under the answer it produced.
     *
     * The chip is the only place where a person sees the price of the question
     * they just asked, so it states money first and the tokens in its tooltip.
     * @param {{ turn: unknown, sessionId?: string }} props - the Turn to price.
     * @returns {object|null} the chip, or nothing while the price is unknown.
     */
    function TurnCostChip({ turn, sessionId }) {
      const t = React.useContext(LocaleContext);
      const [currency] = useCurrency();
      const owner = typeof sessionId === 'string' && sessionId.length > 0
        ? sessionId
        : (typeof turn?.sessionId === 'string' ? turn.sessionId : '');
      const number = turnNumberOf(turn);
      const data = useTurnCosts(owner);
      const entry = data === null || number === null
        ? null
        : (data.turns ?? []).find((item) => item.turn === number);
      if (entry === null || entry === undefined) return null;
      if ((entry.cost ?? 0) <= 0 && (entry.costUsd ?? 0) <= 0) return null;
      const lines = [
        entry.prompt === '' ? t('dockChat') : entry.prompt,
        `${t('turnRequests')}: ${formatInt(entry.requests)} · ${t('turnTools')}: ${formatInt(entry.toolCalls)}`,
        `${t('turnIn')}: ${formatTokens(entry.hit + entry.miss)} (${t('turnCache')} ${formatTokens(entry.hit)}) · ${t('turnOut')}: ${formatTokens(entry.out)}`,
        entry.model === null || entry.model === undefined ? '' : shortModel(entry.model),
        t('dockOpen'),
      ].filter((line) => line !== '');
      return h('button', {
        type: 'button',
        className: 'exp-turn-cost',
        title: lines.join('\n'),
        onClick: () => openSessionHistory(owner),
      },
      h('span', null, t('approx')),
      h('b', null, money(entry.cost, entry.costUsd, entry.costCny, currency)));
    }

    /** Session the statistics panel should open after a click in the usage table. */    const focusListeners = new Set();
    let focusedSession = null;
    /** Panel navigation, injected by `apply`, so one panel can open another. */
    let panelLayout = null;

    /** Which tab of the single expenses entry is open: usage, stats, or settings. */
    const TAB_KEY = 'dsh-expenses:tab';
    const TAB_IDS = ['usage', 'stats', 'settings'];
    let tabCache = null;
    const tabListeners = new Set();

    /**
     * Read the remembered tab.
     * @returns {'usage'|'stats'|'settings'} the current tab.
     */
    function readTab() {
      if (tabCache !== null) return tabCache;
      try {
        const stored = window.localStorage.getItem(TAB_KEY);
        tabCache = TAB_IDS.includes(stored) ? stored : 'usage';
      } catch {
        tabCache = 'usage';
      }
      return tabCache;
    }

    /**
     * Share the chosen tab between the shell and the panels that switch it.
     * @returns {[string, (next: string) => void]} the tab and a setter.
     */
    function useExpensesTab() {
      const [tab, setTab] = React.useState(readTab);
      React.useEffect(() => {
        const onChange = (next) => setTab(next);
        tabListeners.add(onChange);
        return () => { tabListeners.delete(onChange); };
      }, []);
      const set = React.useCallback((next) => {
        tabCache = next;
        try {
          window.localStorage.setItem(TAB_KEY, next);
        } catch {
          // A blocked storage only means the tab resets on reload.
        }
        for (const listener of tabListeners) listener(next);
      }, []);
      return [tab, set];
    }

    /**
     * Open the statistics tab focused on one Session's history.
     * @param {string} sessionId - Session or chat id.
     * @returns {void}
     */
    function openSessionHistory(sessionId) {
      focusedSession = sessionId;
      for (const listener of focusListeners) listener(sessionId);
      tabCache = 'stats';
      for (const listener of tabListeners) listener('stats');
      try {
        window.localStorage.setItem(TAB_KEY, 'stats');
      } catch {
        // A blocked storage only means the tab is not remembered.
      }
      if (panelLayout !== null && typeof panelLayout.selectPanel === 'function') {
        panelLayout.selectPanel(PANEL_ID);
      }
    }

    /** Order of the statistics Session list, remembered between visits. */
    const STATS_SORT_KEY = 'dsh-expenses:stats-sort';
    /** Which model groups are unfolded, remembered between visits. */
    const STATS_MODELS_KEY = 'dsh-expenses:stats-models';
    /** Sortable columns of the statistics list. */
    const STATS_SORT_FIELDS = ['cost', 'requests', 'avg', 'max', 'activity', 'name'];

    /**
     * Read the stored statistics order.
     * @returns {{ key: string, dir: 'asc'|'desc' }} the order to open with.
     */
    function readStatsSort() {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(STATS_SORT_KEY) ?? 'null');
        if (parsed !== null && STATS_SORT_FIELDS.includes(parsed.key)) {
          return { key: parsed.key, dir: parsed.dir === 'asc' ? 'asc' : 'desc' };
        }
      } catch {
        // A blocked preference only means the default order.
      }
      return { key: 'cost', dir: 'desc' };
    }

    /**
     * Read which model groups were unfolded.
     * @returns {object} model name to a boolean.
     */
    function readStatsExpanded() {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(STATS_MODELS_KEY) ?? 'null');
        if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      } catch {
        // A blocked preference only means everything starts folded.
      }
      return {};
    }

    /** Which statistics sections and account cards are folded, remembered between visits. */
    const STATS_FOLD_KEY = 'dsh-expenses:stats-fold';

    /**
     * Read which statistics blocks were folded. A missing key means the default.
     * @returns {object} block key to a boolean (`true` = folded).
     */
    function readStatsFold() {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(STATS_FOLD_KEY) ?? 'null');
        if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      } catch {
        // A blocked preference only means the default view.
      }
      return {};
    }

    /**
     * Store one value under a preferences key.
     * @param {string} key - storage key.
     * @param {unknown} value - JSON value.
     * @returns {void}
     */
    function rememberPreference(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // A blocked storage only means the choice does not survive a reload.
      }
    }

    /** Which account cards and the Go limits block in the accounts editor are folded. */
    const ACCOUNTS_FOLD_KEY = 'dsh-expenses:accounts-fold';

    /**
     * Read which account blocks were folded. A missing key means the default.
     * @returns {object} block key to a boolean (`true` = folded).
     */
    function readAccountsFold() {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(ACCOUNTS_FOLD_KEY) ?? 'null');
        if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      } catch {
        // A blocked preference only means the default view.
      }
      return {};
    }

    /**
     * One USD amount in the currency the panel is showing.
     * @param {number} value - amount in USD.
     * @param {number} fx - roubles per dollar for the day.
     * @param {number} cnyPerUsd - yuan per dollar for the day.
     * @param {'rub'|'usd'|'cny'} currency - which to show.
     * @returns {string} the formatted amount.
     */
    function moneyFromUsd(value, fx, cnyPerUsd, currency) {
      const dollars = value ?? 0;
      if (currency === 'usd') return usd(dollars);
      if (currency === 'cny') return yuan(dollars * (cnyPerUsd > 0 ? cnyPerUsd : 1));
      return rub(dollars * (fx > 0 ? fx : 0));
    }

    /** Milliseconds in one hour, used by the histogram buckets. */
    const HOUR_MS = 3600000;

    /**
     * Bucket a request timeline so it can be drawn as a histogram.
     *
     * The bucket width follows the Session: minutes for a quick exchange, hours
     * for a day of work, days for a long-running chat.
     * @param {Array<{ at: number, costUsd: number, cost: number, costCny: number, model: string }>} requests - priced requests, oldest first.
     * @returns {{ buckets: Array<object>, bucketMs: number }} the bars.
     */
    function histogramOf(requests) {
      if (requests.length === 0) return { buckets: [], bucketMs: 0 };
      const first = requests[0].at;
      const last = requests[requests.length - 1].at;
      const span = Math.max(0, last - first);
      let bucketMs = span <= 3 * HOUR_MS
        ? 5 * 60 * 1000
        : span <= 2 * 24 * HOUR_MS
          ? HOUR_MS
          : span <= 90 * 24 * HOUR_MS ? 24 * HOUR_MS : 7 * 24 * HOUR_MS;
      let start = 0;
      let count = 0;
      for (;;) {
        start = Math.floor(first / bucketMs) * bucketMs;
        count = Math.floor((last - start) / bucketMs) + 1;
        if (count <= 120 || bucketMs > 400 * 24 * HOUR_MS) break;
        bucketMs *= 2;
      }
      const buckets = [];
      for (let index = 0; index < count; index += 1) {
        buckets.push({
          at: start + index * bucketMs, requests: 0, costUsd: 0, cost: 0, costCny: 0, maxUsd: 0, models: new Map(),
        });
      }
      for (const request of requests) {
        const slot = Math.min(buckets.length - 1, Math.floor((request.at - start) / bucketMs));
        const bucket = buckets[slot];
        bucket.requests += 1;
        bucket.costUsd += request.costUsd;
        bucket.cost += request.cost;
        bucket.costCny += request.costCny;
        if (request.costUsd > bucket.maxUsd) bucket.maxUsd = request.costUsd;
        bucket.models.set(request.model, (bucket.models.get(request.model) ?? 0) + request.costUsd);
      }
      return { buckets, bucketMs };
    }

    /**
     * Label one histogram bucket.
     * @param {number} at - bucket start.
     * @param {number} bucketMs - bucket width.
     * @returns {string} a short local label.
     */
    function bucketLabel(at, bucketMs) {
      try {
        const options = bucketMs >= 24 * HOUR_MS
          ? { day: '2-digit', month: '2-digit' }
          : { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' };
        return new Intl.DateTimeFormat(undefined, options).format(new Date(at));
      } catch {
        return '';
      }
    }

    /**
     * One headline number.
     * @param {object} props - label, value, sub-line, and tone.
     * @returns {object} the element.
     */
    function Kpi({ label, value, sub, tone }) {
      return h('div', { className: tone === undefined ? 'exp-kpi' : `exp-kpi exp-kpi-${tone}` },
        h('div', { className: 'exp-kpi-label' }, label),
        h('div', { className: 'exp-kpi-value' }, value),
        sub === undefined ? null : h('div', { className: 'exp-kpi-sub', title: sub }, sub));
    }

    /**
     * The tab strip of the single expenses entry.
     * @returns {object} the element.
     */
    function TabsBar() {
      const t = React.useContext(LocaleContext);
      const [tab, setTab] = useExpensesTab();
      const items = [
        { id: 'usage', label: t('tabUsage') },
        { id: 'stats', label: t('statsNav') },
        { id: 'settings', label: t('accountsNav') },
      ];
      return h('div', { className: 'exp-tabs', role: 'tablist' },
        items.map((item) => h('button', {
          key: item.id,
          type: 'button',
          role: 'tab',
          className: tab === item.id ? 'exp-tab exp-tab-on' : 'exp-tab',
          'aria-selected': tab === item.id,
          onClick: () => setTab(item.id),
        }, item.label)));
    }

    /**
     * The single side-panel entry: one tab strip over the three views.
     * @returns {object} the element.
     */
    function ExpensesHub() {
      const [tab] = useExpensesTab();
      if (tab === 'stats') return h(StatsPanel);
      if (tab === 'settings') return h(SettingsPanel);
      return h(ExpensesPanel);
    }

    /**
     * The statistics panel.
     * @returns {object} the element.
     */
    function StatsPanel() {
      const t = React.useContext(LocaleContext);
      const [currency, setCurrency] = useCurrency();
      const [stats, setStats] = React.useState(() => readCachedPayload('stats'));
      const [status, setStatus] = React.useState(() => (readCachedPayload('stats') === null ? 'loading' : 'ready'));
      /** True while the painted numbers are the previous visit's answer. */
      const [stale, setStale] = React.useState(() => readCachedPayload('stats') !== null);
      const [error, setError] = React.useState('');
      const [selectedId, setSelectedId] = React.useState(null);
      const [history, setHistory] = React.useState(null);
      const [historyStatus, setHistoryStatus] = React.useState('idle');
      /** `all` shows every Session's timeline; `session` shows the picked one. */
      const [historyMode, setHistoryMode] = React.useState('all');
      /** Bucket width of the shared history: day, week, or month. */
      const [grain, setGrain] = React.useState('day');
      /** Bar the user clicked, so the peak bar can state its own figures. */
      const [pickedBar, setPickedBar] = React.useState(null);
      /** Whether sub-agent Sessions appear in the statistics list. */
      const [showSubagents, setShowSubagents] = React.useState(true);
      /** Which money split the card shows: the opened Session alone, or its branch. */
      const [compositionScope, setCompositionScope] = React.useState('own');
      /** Start of the bucket the user clicked, or null for the whole history. */
      const [pickedBucket, setPickedBucket] = React.useState(null);
      const [expanded, setExpanded] = React.useState(readStatsExpanded);
      const [sort, setSort] = React.useState(readStatsSort);
      const [search, setSearch] = React.useState('');
      const [showAll, setShowAll] = React.useState(false);
      /** Outcome of the last deal recomputation, shown beside the button. */
      const [dealState, setDealState] = React.useState('idle');
      /** Folded statistics blocks; `true` means closed. Account cards default to closed. */
      const [fold, setFold] = React.useState(readStatsFold);
      const alive = React.useRef(true);

      /** Whether a block is closed, honouring its own default. */
      const isFolded = (key, defaultClosed = false) => {
        const stored = fold[key];
        return typeof stored === 'boolean' ? stored : defaultClosed;
      };

      /** Fold or unfold one block; the choice survives a reload. */
      const toggleFold = (key, defaultClosed = false) => {
        setFold((previous) => {
          const current = typeof previous[key] === 'boolean' ? previous[key] : defaultClosed;
          return { ...previous, [key]: !current };
        });
      };

      /** Open one block, e.g. the history after a Session was picked. */
      const unfold = (key) => {
        setFold((previous) => (previous[key] === false ? previous : { ...previous, [key]: false }));
      };

      /** The caret that toggles one section. */
      const foldCaret = (key, defaultClosed = false) => h('button', {
        type: 'button',
        className: 'exp-fold-btn',
        title: isFolded(key, defaultClosed) ? t('foldOpen') : t('foldClose'),
        'aria-expanded': !isFolded(key, defaultClosed),
        'aria-label': isFolded(key, defaultClosed) ? t('foldOpen') : t('foldClose'),
        onClick: () => { toggleFold(key, defaultClosed); },
      }, h('span', { className: 'exp-chevron' }, isFolded(key, defaultClosed) ? '▸' : '▾'));

      /** Pick a Session in the history and make sure the history is visible. */
      const pickSession = (id) => {
        setSelectedId(id);
        setHistoryMode('session');
        unfold('history');
      };

      /** Pull the aggregate payload. */
      const load = React.useCallback(async () => {
        try {
          const response = await fetch(`${API}/stats`, { headers: { accept: 'application/json' } });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload = await response.json();
          if (!alive.current) return;
          writeCachedPayload('stats', payload);
          setStats(payload);
          setStatus('ready');
          setStale(false);
          // Open the costliest Session right away: an empty right column explains nothing.
          const firstPick = [...(payload.sessions ?? [])].sort((left, right) => right.costUsd - left.costUsd)[0]?.id ?? null;
          setSelectedId((previous) => previous ?? firstPick);
        } catch (cause) {
          if (!alive.current) return;
          setStatus('error');
          setError(String(cause?.message ?? cause));
        }
      }, []);

      /**
       * Ask the host to recompute every account's deal from this month's usage.
       *
       * The button exists because the multiplier is arithmetic, not knowledge:
       * a subscription's worth changes as the month is used up, and asking a
       * person to divide list spend by the fee every day is not a feature.
       */
      const actualizeDeals = React.useCallback(async () => {
        setDealState('saving');
        try {
          const response = await fetch(`${API}/accounts-actualize`, { method: 'POST' });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload = await response.json();
          if (!alive.current) return;
          setDealState('saved');
          await load();
        } catch (cause) {
          if (!alive.current) return;
          setDealState('error');
          setError(String(cause?.message ?? cause));
        }
      }, [load]);

      /** Pull one Session's timeline. */
      const loadHistory = React.useCallback(async (id) => {
        if (typeof id !== 'string' || id === '') return;
        setHistoryStatus('loading');
        try {
          const response = await fetch(`${API}/history?id=${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload = await response.json();
          if (!alive.current) return;
          if (payload?.found !== true) {
            setHistory(null);
            setHistoryStatus('missing');
            return;
          }
          setHistory(payload);
          setHistoryStatus('ready');
        } catch (cause) {
          if (!alive.current) return;
          setHistoryStatus('error');
          setError(String(cause?.message ?? cause));
        }
      }, []);

      React.useEffect(() => {
        alive.current = true;
        void load();
        const timer = window.setInterval(() => { void load(); }, 30000);
        return () => {
          alive.current = false;
          window.clearInterval(timer);
        };
      }, [load]);

      React.useEffect(() => {
        if (selectedId !== null) void loadHistory(selectedId);
      }, [selectedId, loadHistory]);

      React.useEffect(() => {
        const onFocus = (id) => {
          pickSession(id);
        };
        focusListeners.add(onFocus);
        if (focusedSession !== null) {
          pickSession(focusedSession);
        }
        return () => { focusListeners.delete(onFocus); };
      }, []);

      React.useEffect(() => { rememberPreference(STATS_SORT_KEY, sort); }, [sort]);
      React.useEffect(() => { rememberPreference(STATS_MODELS_KEY, expanded); }, [expanded]);
      React.useEffect(() => { rememberPreference(STATS_FOLD_KEY, fold); }, [fold]);

      const fx = stats?.fx ?? 0;
      const cny = stats?.cnyPerUsd ?? 0;
      const sessions =
        stats?.sessions ?? [];
      const needle = search.trim().toLocaleLowerCase('ru');
      const sorted = sessions
        .filter((row) => showSubagents || row.subagent !== true)
        .filter((row) => needle === '' || String(row.title ?? row.id).toLocaleLowerCase('ru').includes(needle))
        .sort((left, right) => {
          const direction = sort.dir === 'asc' ? 1 : -1;
          switch (sort.key) {
            case 'name': {
              const order = String(left.title ?? left.id).localeCompare(String(right.title ?? right.id), 'ru');
              return order === 0 ? right.costUsd - left.costUsd : order * direction;
            }
            case 'requests': return (left.requests - right.requests) * direction;
            case 'avg': return (left.avgUsd - right.avgUsd) * direction;
            case 'max': return (left.maxUsd - right.maxUsd) * direction;
            case 'activity': return ((left.lastActivity ?? 0) - (right.lastActivity ?? 0)) * direction;
            default: return (left.costUsd - right.costUsd) * direction;
          }
        });
      const totals = stats?.totals ?? { requests: 0, costUsd: 0, cacheHitRate: 0 };
      const extremes = stats?.requestStats ?? { avgUsd: 0, maxUsd: 0, minUsd: 0, max: null, min: null };
      const cacheAlerts = stats?.cache?.alerts ?? [];

      /** The 26-week daily spend grid, Monday-first like a calendar. */
      const heatBlock = () => {
        const days = stats?.heat ?? [];
        if (days.length === 0) return null;
        const max = Math.max(...days.map((day) => day.costUsd), 0.000001);
        const cells = [];
        const pad = (new Date(`${days[0].day}T00:00:00`).getDay() + 6) % 7;
        for (let index = 0; index < pad; index += 1) {
          cells.push(h('div', { key: `pad${index}`, className: 'exp-heat-cell', style: { visibility: 'hidden' } }));
        }
        for (const day of days) {
          const level = day.costUsd <= 0
            ? 0
            : day.costUsd >= max * 0.75 ? 4 : day.costUsd >= max * 0.4 ? 3 : day.costUsd >= max * 0.15 ? 2 : 1;
          cells.push(h('div', {
            key: day.day,
            className: level === 0 ? 'exp-heat-cell' : `exp-heat-cell exp-heat-${level}`,
            title: `${day.day} · ${day.requests} · ${moneyFromUsd(day.costUsd, fx, cny, currency)}`,
          }));
        }
        const costliest = days.reduce((best, day) => (day.costUsd > best.costUsd ? day : best), days[0]);
        return h('div', { style: { marginBottom: 14 } },
          h('div', { className: 'exp-subhead' },
            foldCaret('heat'),
            h('div', { className: 'exp-subtitle-sm' }, t('heatTitle')),
            h('span', { className: 'exp-hint' }, t('heatHint'))),
          isFolded('heat') ? null : h('div', null,
            h('div', { className: 'exp-heat' }, cells),
            h('div', { className: 'exp-hint', style: { marginTop: 6 } },
              `${t('heatCheap')} → ${t('heatRich')} · ${t('heatMax')}: ${moneyFromUsd(costliest.costUsd, fx, cny, currency)} (${costliest.day})`)));
      };

      /** One sortable chip of the Session list. */
      const sortChip = (key, label) => h('button', {
        type: 'button',
        className: sort.key === key ? 'exp-chip-btn exp-chip-on' : 'exp-chip-btn',
        onClick: () => setSort((previous) => (previous.key === key
          ? { key, dir: previous.dir === 'asc' ? 'desc' : 'asc' }
          : { key, dir: key === 'name' ? 'asc' : 'desc' })),
      }, sort.key === key ? `${label} ${sort.dir === 'asc' ? '↑' : '↓'}` : label);

      /** One clickable Session row. */
      const sessionRow = (row) => h('div', {
        key: row.id,
        className: selectedId === row.id && historyMode === 'session' ? 'exp-row exp-row-click exp-row-on' : 'exp-row exp-row-click',
        onClick: () => { pickSession(row.id); },
        title: row.id,
      },
      h('span', { className: 'exp-row-name', style: row.subagent === true ? { paddingLeft: 14, opacity: 0.85 } : undefined },
        h('span', null, row.title ?? row.id),
        row.subagent === true
          ? h('span', { className: 'exp-badge', style: { marginLeft: 6 } }, t('subagent'))
          : null),
      h('span', { className: 'exp-row-num' }, formatInt(row.requests)),
      h('span', { className: 'exp-row-num', title: t('avgRequest') }, moneyFromUsd(row.avgUsd, fx, cny, currency)),
      h('span', { className: 'exp-row-cost' }, moneyFromUsd(row.costUsd, fx, cny, currency)));

      /**
       * The shared timeline: every Session's requests in one histogram plus the
       * newest requests, each row a jump into its own Session history.
       * @returns {object} the element.
       */
      const allHistoryBlock = () => {
        const buckets = stats?.timelines?.[grain] ?? [];
        const recentAll = stats?.recentRequests ?? [];
        const periodStart = (at) => {
          const date = new Date(at);
          if (grain === 'month') return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
          date.setHours(0, 0, 0, 0);
          if (grain === 'week') return date.getTime() - ((date.getDay() + 6) % 7) * 86400000;
          return date.getTime();
        };
        const periodEnd = (at) => {
          if (grain === 'month') {
            const date = new Date(at);
            return new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime();
          }
          const step = grain === 'week' ? 7 : 1;
          return at + step * 86400000;
        };
        const recent = (pickedBucket === null
          ? recentAll
          : recentAll.filter((request) => request.at >= pickedBucket && request.at < periodEnd(pickedBucket)))
          .slice()
          .sort((left, right) => right.at - left.at);
        let peak = 0;
        for (const bucket of buckets) if (bucket.costUsd > peak) peak = bucket.costUsd;
        // The bar that holds the costliest single request is the only one that
        // states its own average and maximum; the rest stay silent.
        let peakBucket = null;
        for (const bucket of buckets) {
          if (peakBucket === null || (bucket.maxUsd ?? 0) > (peakBucket.maxUsd ?? 0)) peakBucket = bucket;
        }
        const picked = pickedBar === null ? null : buckets[pickedBar];
        const label = (at) => {
          try {
            const options = grain === 'month'
              ? { month: 'short', year: '2-digit' }
              : grain === 'week'
                ? { day: '2-digit', month: '2-digit' }
                : { day: '2-digit', month: '2-digit' };
            return new Intl.DateTimeFormat(undefined, options).format(new Date(at));
          } catch {
            return '';
          }
        };
        return h('div', null,
          h('div', { className: 'exp-subhead' },
            h('div', { className: 'exp-subtitle-sm' }, t('allSessionsHistory')),
            h('span', { className: 'exp-hint' }, t('newestFirst')),
            h('div', { className: 'exp-toolbar' },
              h('button', {
                type: 'button',
                className: grain === 'day' ? 'exp-chip-btn exp-chip-on' : 'exp-chip-btn',
                onClick: () => { setGrain('day'); setPickedBucket(null); },
              }, t('grainDay')),
              h('button', {
                type: 'button',
                className: grain === 'week' ? 'exp-chip-btn exp-chip-on' : 'exp-chip-btn',
                onClick: () => { setGrain('week'); setPickedBucket(null); },
              }, t('grainWeek')),
              h('button', {
                type: 'button',
                className: grain === 'month' ? 'exp-chip-btn exp-chip-on' : 'exp-chip-btn',
                onClick: () => { setGrain('month'); setPickedBucket(null); },
              }, t('grainMonth'))),
            pickedBucket === null ? null : h('button', {
              type: 'button', className: 'exp-chip-btn',
              onClick: () => setPickedBucket(null),
            }, `${label(pickedBucket)} ×`),
            h('span', { className: 'exp-hint' }, `${formatInt(totals.requests)} ${t('requestsShort').toLocaleLowerCase('ru')}`),
            h('span', { className: 'exp-hint' }, moneyFromUsd(totals.costUsd, fx, cny, currency))),
          buckets.length === 0 ? h('div', { className: 'exp-empty' }, t('historyEmpty')) : h('div', null,
            h('div', { className: 'exp-bars' }, buckets.map((bucket, index) => h('div', {
              key: index,
              className: 'exp-bar-slot',
              style: { cursor: 'pointer' },
              title: `${label(bucket.at)} · ${bucket.requests} · ${moneyFromUsd(bucket.costUsd, fx, cny, currency)}`,
              onClick: () => {
                setPickedBucket((previous) => (previous === bucket.at ? null : bucket.at));
                setPickedBar((previous) => (previous === index ? null : index));
              },
            }, h('div', {
              className: picked === bucket ? 'exp-bar exp-bar-picked' : 'exp-bar',
              style: { height: `${peak === 0 ? 0 : Math.max(2, (bucket.costUsd / peak) * 100)}%` },
            })))),
            picked !== null && picked === peakBucket
              ? h('div', { className: 'exp-figures' },
                `${t('avgRequest')}: ${moneyFromUsd(picked.avgUsd ?? 0, fx, cny, currency)} · `
                + `${t('maxRequest')}: ${moneyFromUsd(picked.maxUsd ?? 0, fx, cny, currency)}`)
              : null,
            h('div', { className: 'exp-axis' },
              h('span', null, label(buckets[0].at)),
              h('span', null, label(buckets[buckets.length - 1].at)))),
          h('div', { className: 'exp-wrap', style: { marginTop: 8 } },
            h('table', { className: 'exp-table exp-rate-table' },
              h('thead', null, h('tr', null,
                h('th', null, t('when')),
                h('th', null, t('session')),
                h('th', { className: 'exp-num' }, t('cost')))),
              h('tbody', null, recent.length === 0
                ? h('tr', null, h('td', { colSpan: 3, className: 'exp-muted' }, t('historyEmpty')))
                : recent.map((request, index) => h('tr', {
                  key: `${request.at}:${index}`,
                  style: { cursor: 'pointer' },
                  title: request.sessionId,
                  onClick: () => { pickSession(request.sessionId); },
                },
                h('td', { className: 'exp-muted' }, formatDate(request.at)),
                h('td', null, h('div', { className: 'exp-row-name' }, request.title ?? request.sessionId),
                  h('div', { className: 'exp-muted' }, shortModel(request.model))),
                h('td', { className: 'exp-num exp-cost' }, moneyFromUsd(request.costUsd, fx, cny, currency))))))));
      };

      /**
       * What the session's money went into: one bar, its legend, and the tools.
       *
       * The provider bills a prompt as a whole, so this split is rebuilt from the
       * journal and is shown with a tilde; the bill itself stays exact above.
       * @param {object|null} composition - the host's composition payload.
       * @returns {object|null} the card, or null when there is nothing to show.
       */
      const compositionBlock = (own, branch, scope, setScope) => {
        const hasBranch = branch !== null && branch !== undefined;
        const composition = hasBranch && scope === 'branch' ? branch : own;
        if (composition === null || composition === undefined) return null;
        // A chat continued from another one has history but no requests of its
        // own yet, so there is nothing to divide.
        if ((composition.requests ?? 0) === 0) {
          return h('div', { className: 'exp-mix-block' },
            h('div', { className: 'exp-subhead' },
              h('div', { className: 'exp-subtitle-sm' }, t('compositionTitle')),
              h('span', { className: 'exp-hint' }, t('compositionHint'))),
            h('div', { className: 'exp-note exp-note-tight' }, t('compositionEmpty')));
        }
        const parts = (composition.categories ?? []).filter((entry) => entry.tokens > 0);
        const tools = composition.tools ?? [];
        const unused = tools.filter((entry) => entry.unused === true);
        /** Tools whose schema is paid every request and that were never called. */
        const deadTools = composition.unusedList ?? [];
        const inject = composition.inject ?? [];
        const groups = composition.groups ?? [];
        const plugins = (composition.plugins ?? []).length > 1 ? composition.plugins : [];
        const labelOf = (key) => {
          switch (key) {
            case 'system': return t('catSystem');
            case 'tools': return t('catTools');
            case 'user': return t('catUser');
            case 'inject': return t('catInject');
            case 'skill': return t('catSkill');
            case 'assistant': return t('catAssistant');
            case 'results': return t('catResults');
            case 'reasoning': return t('catReasoning');
            case 'answer': return t('catAnswer');
            default: return key;
          }
        };
        const hintOf = (key) => {
          if (key.startsWith('file:')) return key.slice(5);
          if (key.startsWith('skill:')) return key.slice(6);
          return key;
        };
        /** A tool family said in words, so the bill is readable without the wire names. */
        const groupLabel = (key) => {
          switch (key) {
            case 'read': return t('groupRead');
            case 'edit': return t('groupEdit');
            case 'shell': return t('groupShell');
            case 'browser': return t('groupBrowser');
            case 'web': return t('groupWeb');
            case 'agents': return t('groupAgents');
            case 'schedule': return t('groupSchedule');
            case 'ui': return t('groupUi');
            case 'system': return t('groupSystem');
            default: return t('groupOther');
          }
        };
        const scopeChips = hasBranch
          ? h('div', { className: 'exp-toolbar' },
            h('button', {
              type: 'button',
              className: scope === 'own' ? 'exp-chip-btn exp-chip-on' : 'exp-chip-btn',
              onClick: () => setScope('own'),
            }, t('compositionOwn')),
            h('button', {
              type: 'button',
              className: scope === 'branch' ? 'exp-chip-btn exp-chip-on' : 'exp-chip-btn',
              onClick: () => setScope('branch'),
            }, `${t('compositionBranch')} · ${branch.sessions}`))
          : null;
        return h('div', { className: 'exp-mix-block' },
          h('div', { className: 'exp-subhead' },
            h('div', { className: 'exp-subtitle-sm' }, t('compositionTitle')),
            h('span', { className: 'exp-hint' }, `${t('compositionHint')} · ${moneyFromUsd(composition.totals.costUsd, fx, cny, currency)}`),
            scopeChips),
          h('div', { className: 'exp-mix' }, parts.map((entry) => h('div', {
            key: entry.key,
            className: `exp-mix-part exp-mix-${entry.key}`,
            style: { width: `${entry.share * 100}%` },
            title: `${labelOf(entry.key)} · ${(entry.share * 100).toFixed(1)}% · ${moneyFromUsd(entry.costUsd, fx, cny, currency)}`,
          }))),
          h('div', { className: 'exp-legend' }, parts.map((entry) => h('div', { key: entry.key, className: 'exp-legend-row' },
            h('span', { className: `exp-dot exp-mix-${entry.key}` }),
            h('span', { className: 'exp-legend-name' }, labelOf(entry.key)),
            h('span', { className: 'exp-num' }, h(TokenCount, { value: entry.tokens })),
            h('span', { className: 'exp-num' }, `${(entry.share * 100).toFixed(1)}%`),
            h('span', { className: 'exp-num exp-cost' }, moneyFromUsd(entry.costUsd, fx, cny, currency))))),
          h('div', { className: 'exp-note exp-note-tight' }, t('compositionNote')),
          (composition.inheritedEvents ?? 0) > 0
            ? h('div', { className: 'exp-note exp-note-tight' }, t('compositionInherited'))
            : null,
          composition.branch === true && composition.truncated === true
            ? h('div', { className: 'exp-note exp-note-tight' },
              `${t('compositionPartial')} ${composition.read} ${t('ofWord')} ${composition.sessions}`)
            : null,
          inject.length === 0 ? null : h('div', null,
            h('div', { className: 'exp-subhead' },
              h('div', { className: 'exp-subtitle-sm' }, t('injectTitle')),
              h('span', { className: 'exp-hint' }, t('injectHint'))),
            h('div', { className: 'exp-wrap' },
              h('table', { className: 'exp-table exp-rate-table' },
                h('tbody', null, inject.map((entry) => h('tr', { key: entry.key },
                  h('td', { title: entry.key }, hintOf(entry.key)),
                  h('td', { className: 'exp-num' }, h(TokenCount, { value: entry.tokens })),
                  h('td', { className: 'exp-num exp-cost' }, moneyFromUsd(entry.costUsd, fx, cny, currency)))))))),
          groups.length === 0 ? null : h('div', null,
            h('div', { className: 'exp-subhead' },
              h('div', { className: 'exp-subtitle-sm' }, t('groupsTitle')),
              h('span', { className: 'exp-hint' }, t('groupsHint'))),
            h('div', { className: 'exp-wrap' },
              h('table', { className: 'exp-table exp-rate-table' },
                h('tbody', null, groups.map((entry) => h('tr', { key: `group:${entry.key}` },
                  h('td', { title: `${formatInt(entry.tools)} ${t('toolName')}` }, groupLabel(entry.key)),
                  h('td', { className: 'exp-num', title: t('toolCalls') }, formatInt(entry.calls)),
                  h('td', { className: 'exp-num exp-cost' }, moneyFromUsd(entry.costUsd, fx, cny, currency)))))))),
          tools.length === 0 ? null : h('div', null,
            h('div', { className: 'exp-subhead' },
              h('div', { className: 'exp-subtitle-sm' }, t('toolsTitle')),
              h('span', { className: 'exp-hint' }, t('toolsHint')),
              composition.toolsTotal > tools.length
                ? h('span', { className: 'exp-hint' }, `${tools.length} ${t('ofWord')} ${composition.toolsTotal}`)
                : null,
              unused.length > 0
                ? h('span', { className: 'exp-badge exp-badge-warn' }, `${t('unusedTools')}: ${composition.unusedTools}`)
                : null),
            h('div', { className: 'exp-wrap' },
              h('table', { className: 'exp-table exp-rate-table' },
                h('thead', null, h('tr', null,
                  h('th', null, t('toolName')),
                  h('th', { className: 'exp-num' }, t('toolCalls')),
                  h('th', { className: 'exp-num' }, t('toolSchema')),
                  h('th', { className: 'exp-num' }, t('toolResult')),
                  h('th', { className: 'exp-num' }, t('cost')))),
                h('tbody', null, tools.map((entry) => h('tr', { key: entry.name },
                  h('td', { title: `${entry.name}${entry.plugin === null || entry.plugin === undefined ? '' : ` · ${entry.plugin}`}` },
                    entry.name,
                    entry.unused === true ? h('span', { className: 'exp-badge exp-badge-warn exp-badge-inline' }, t('unusedTool')) : null),
                  h('td', { className: 'exp-num' }, formatInt(entry.calls)),
                  h('td', { className: 'exp-num', title: t('toolSchema') }, formatTokens(entry.tokens)),
                  h('td', { className: 'exp-num', title: t('toolResultShort') }, formatTokens(entry.resultTokens)),
                  h('td', { className: 'exp-num exp-cost' }, moneyFromUsd(entry.costUsd, fx, cny, currency)))))))),
          plugins.length === 0 ? null : h('div', null,
            h('div', { className: 'exp-subhead' },
              h('div', { className: 'exp-subtitle-sm' }, t('pluginsTitle')),
              h('span', { className: 'exp-hint' }, t('pluginsHint'))),
            h('div', { className: 'exp-wrap' },
              h('table', { className: 'exp-table exp-rate-table' },
                h('thead', null, h('tr', null,
                  h('th', null, t('pluginName')),
                  h('th', { className: 'exp-num' }, t('toolName')),
                  h('th', { className: 'exp-num' }, t('toolCalls')),
                  h('th', { className: 'exp-num' }, t('cost')))),
                h('tbody', null, plugins.map((entry) => h('tr', { key: entry.name },
                  h('td', { title: entry.name }, entry.name),
                  h('td', { className: 'exp-num' }, formatInt(entry.tools)),
                  h('td', { className: 'exp-num' }, formatInt(entry.calls)),
                  h('td', { className: 'exp-num exp-cost' }, moneyFromUsd(entry.costUsd, fx, cny, currency)))))))),
          deadTools.length === 0 ? null : h('div', null,
            h('div', { className: 'exp-subhead' },
              h('div', { className: 'exp-subtitle-sm' }, t('deadTitle')),
              h('span', { className: 'exp-hint' }, `${t('deadHint')} · ${composition.unusedTools}`)),
            h('div', { className: 'exp-wrap' },
              h('table', { className: 'exp-table exp-rate-table' },
                h('tbody', null, deadTools.map((entry) => h('tr', { key: `dead:${entry.name}` },
                  h('td', { title: entry.name }, entry.name),
                  h('td', { className: 'exp-num' }, formatTokens(entry.tokens)),
                  h('td', { className: 'exp-num exp-cost' }, moneyFromUsd(entry.costUsd, fx, cny, currency)))))))));
      };

      /** The history block: session facts, extremes, histogram, requests. */
      const historyBlock = () => {
        if (historyStatus === 'loading' && history === null) {
          return h('div', { className: 'exp-note' }, t('loading'));
        }
        if (history === null) return h('div', { className: 'exp-empty' }, t('historyHint'));
        const session = history.session;
        const figures = history.stats;
        const chart = histogramOf(history.requests);
        let peak = 0;
        for (const bucket of chart.buckets) if (bucket.costUsd > peak) peak = bucket.costUsd;
        const newest = history.requests.slice().sort((left, right) => right.at - left.at);
        const shown = showAll ? newest : newest.slice(0, 120);
        const rows = shown.map((request, index) => h('tr', { key: `${request.at}:${index}` },
          h('td', null, formatDate(request.at)),
          h('td', null, shortModel(request.model)),
          h('td', { className: 'exp-num' }, formatTokens(request.hit + request.miss)),
          h('td', { className: 'exp-num', title: `${formatTokens(request.hit)} / ${formatTokens(request.miss)}` },
            request.hit + request.miss === 0 ? '—' : `${Math.round((request.hit / (request.hit + request.miss)) * 100)}%`),
          h('td', { className: 'exp-num' }, formatTokens(request.out)),
          h('td', { className: 'exp-num exp-cost' }, moneyFromUsd(request.costUsd, fx, cny, currency))));
        const contextText = session.contextWindow > 0
          ? `${formatTokens(session.promptTokens)} ${t('ofWord')} ${formatTokens(session.contextWindow)}`
          : formatTokens(session.promptTokens);
        const branch = history.rollup ?? null;
        const branchAgents = branch === null ? 0 : Number(branch.subagents) || 0;
        return h('div', null,
          h('div', { className: 'exp-subhead' },
            h('div', { className: 'exp-subtitle-sm' }, session.title ?? session.id),
            session.chat === true ? h('span', { className: 'exp-badge' }, t('chatTag')) : null,
            h('span', { className: 'exp-hint' }, `${formatInt(session.turns)} ${t('turnsShort')} · ${formatInt(figures.count)} ${t('stepsShort')}`),
            h('span', { className: 'exp-hint' }, `${t('contextShort')}: ${contextText}`),
            // The composer states the whole branch, so the history must too.
            branchAgents === 0 ? null : h('span', { className: 'exp-hint' },
              `+ ${branchAgents} ${plural(branchAgents, t('subagentOne'), t('subagentFew'), t('subagentMany'))}`
              + ` · ${moneyFromUsd(branch.agents.costUsd, fx, cny, currency)}`)),
          h('div', { className: 'exp-kpis' },
            h(Kpi, { label: t('avgRequest'), value: moneyFromUsd(figures.avgUsd, fx, cny, currency), sub: `${figures.count} ${t('requestsShort').toLocaleLowerCase('ru')}` }),
            h(Kpi, { label: t('maxRequest'), tone: 'max', value: moneyFromUsd(figures.maxUsd, fx, cny, currency), sub: figures.max === null ? undefined : `${formatDate(figures.max.at)} · ${shortModel(figures.max.model)}` }),
            h(Kpi, { label: t('minRequest'), tone: 'min', value: moneyFromUsd(figures.minUsd, fx, cny, currency), sub: figures.min === null ? undefined : `${formatDate(figures.min.at)} · ${shortModel(figures.min.model)}` }),
            h(Kpi, {
              label: t('cost'),
              value: moneyFromUsd(branch === null ? figures.totalUsd : branch.total.costUsd, fx, cny, currency),
              sub: `${Math.round(figures.cacheHitRate * 100)}% ${t('cacheHit')}`,
            })),
          compositionBlock(history.composition, history.branchComposition, compositionScope, setCompositionScope),
          h('div', { className: 'exp-subhead' },
            h('div', { className: 'exp-subtitle-sm' }, t('requestsTable')),
            h('span', { className: 'exp-hint' }, `${figures.count}`),
            h('span', { className: 'exp-hint' }, t('newestFirst')),
            history.truncated ? h('span', { className: 'exp-badge exp-badge-warn' }, '>5000') : null),
          chart.buckets.length === 0 ? null : h('div', null,
            h('div', { className: 'exp-bars' }, chart.buckets.map((bucket, index) => h('div', {
              key: index,
              className: 'exp-bar-slot',
              style: { cursor: 'pointer' },
              title: `${bucketLabel(bucket.at, chart.bucketMs)} · ${bucket.requests} · ${moneyFromUsd(bucket.costUsd, fx, cny, currency)}`,
              onClick: () => setPickedBar((previous) => (previous === index ? null : index)),
            }, h('div', {
              className: pickedBar === index ? 'exp-bar exp-bar-picked' : 'exp-bar',
              style: { height: `${peak === 0 ? 0 : Math.max(2, (bucket.costUsd / peak) * 100)}%` },
            })))),
            pickedBar !== null && chart.buckets[pickedBar] !== undefined && chart.buckets[pickedBar].maxUsd >= Math.max(...chart.buckets.map((bucket) => bucket.maxUsd ?? 0))
              ? h('div', { className: 'exp-figures' },
                `${t('avgRequest')}: ${moneyFromUsd(chart.buckets[pickedBar].requests === 0 ? 0 : chart.buckets[pickedBar].costUsd / chart.buckets[pickedBar].requests, fx, cny, currency)} · `
                + `${t('maxRequest')}: ${moneyFromUsd(chart.buckets[pickedBar].maxUsd, fx, cny, currency)}`)
              : null,
            h('div', { className: 'exp-axis' },
              h('span', null, bucketLabel(chart.buckets[0].at, chart.bucketMs)),
              h('span', null, bucketLabel(chart.buckets[chart.buckets.length - 1].at, chart.bucketMs)))),
          h('div', { className: 'exp-wrap' },
            h('table', { className: 'exp-table' },
              h('thead', null, h('tr', null,
                h('th', null, t('when')),
                h('th', null, t('model')),
                h('th', { className: 'exp-num' }, t('inputTokens')),
                h('th', { className: 'exp-num' }, t('cacheShare')),
                h('th', { className: 'exp-num' }, t('outputTokens')),
                h('th', { className: 'exp-num' }, t('cost')))),
              h('tbody', null, rows))),
          history.requests.length > 120
            ? h('button', {
              type: 'button', className: 'exp-btn exp-btn-sm', style: { marginTop: 8 },
              onClick: () => setShowAll((previous) => !previous),
            }, showAll ? t('hideWord') : `${t('showAll')} (${history.requests.length})`)
            : null);
      };

      /**
       * The accounts card: what was prepaid, what is left, and which model ate
       * the shared pool. A provider nobody described is still listed, so an
       * unpaid account is visible instead of silently missing.
       * @returns {object | null} the block, or null when no account exists yet.
       */
      const accountsBlock = () => {
        const list = stats?.accounts ?? [];
        if (list.length === 0) return null;
        const money = (amount) => moneyFromUsd(amount, fx, cny, currency);
        return h('div', { style: { marginTop: 14 } },
          h('div', { className: 'exp-subhead' },
            foldCaret('accounts'),
            h('div', { className: 'exp-subtitle-sm' }, t('accountsTitle')),
            h('span', { className: 'exp-hint' }, t('accountsHint')),
            h('button', {
              type: 'button',
              className: 'exp-chip-btn',
              style: { marginLeft: 'auto' },
              title: t('accDealHint'),
              onClick: () => { void actualizeDeals(); },
              disabled: dealState === 'saving',
            }, dealState === 'saving' ? t('accDealWorking') : dealState === 'saved' ? t('accDealDone') : t('accDealActualize'))),
          isFolded('accounts') ? null : h('div', null, list.map((account) => {
            const deposited = account.tokens?.depositedUsd ?? 0;
            const remaining = account.tokens?.remainingUsd ?? 0;
            const overdrawn = account.tokens?.overdrawn === true || (deposited > 0 && remaining < 0);
            const rate = account.rateRub ?? 0;
            const plan = account.plan ?? { name: '', usdPerMonth: 0, renewDay: 0 };
            const models = (account.models ?? []).slice(0, 6);
            const share = (amount) => (account.spentUsd > 0 ? Math.round((amount / account.spentUsd) * 100) : 0);
            const deal = account.deal ?? { free: false, effective: 0, realUsd: account.spentUsd, savedUsd: 0 };
            const mult = deal.effective ?? 0;
            // A published allowance is per model, so the headline number is the
            // best one in the plan and is labelled as such.
            const perModel = Object.entries(deal.models ?? {})
              .filter(([, usd]) => Number(usd) > 0 && Number(deal.feeUsd) > 0)
              .map(([model, usd]) => ({ model, mult: Number(usd) / Number(deal.feeUsd) }))
              .sort((left, right) => right.mult - left.mult);
            const dealBadge = deal.free === true
              ? h('span', { className: 'exp-badge' }, t('accFree'))
              : mult > 1
                ? h('span', {
                  className: 'exp-badge',
                  title: perModel.length === 0
                    ? t('accDealHint')
                    : perModel.map((entry) => `${compactModel(entry.model)} ×${formatMult(entry.mult)}`).join(' · '),
                }, `${perModel.length === 0 ? '' : `${t('accDealUpTo')} `}×${formatMult(mult)}`)
                : null;
            const leftover = overdrawn
              ? h('span', { className: 'exp-acc-over' }, `${t('accOverdrawn')}: ${money(Math.abs(remaining))}`)
              : h('span', null, `${t('accRemaining')}: ${money(remaining)}`);
            const cardKey = `acc:${account.id}`;
            const closed = isFolded(cardKey, true);
            return h('div', { key: account.id, className: 'exp-acc-card' },
              h('button', {
                type: 'button',
                className: 'exp-acc-head exp-acc-toggle',
                'aria-expanded': !closed,
                title: closed ? t('foldOpen') : t('foldClose'),
                onClick: () => toggleFold(cardKey, true),
              },
                h('span', { className: 'exp-chevron' }, closed ? '▸' : '▾'),
                h('span', { className: 'exp-acc-name' }, account.title ?? account.id),
                (account.title ?? '') === account.id ? null : h('span', { className: 'exp-hint' }, account.id),
                !account.configured
                  ? h('span', { className: 'exp-badge exp-badge-warn' }, t('accNotConfigured'))
                  : null,
                plan.usdPerMonth > 0
                  ? h('span', { className: 'exp-badge' }, `${t('accPlan')}: ${plan.name === '' ? '' : `${plan.name} · `}$${plan.usdPerMonth}`)
                  : null,
                rate > 0 ? h('span', { className: 'exp-badge' }, `${t('accRate')}: ${formatRub(rate)} ₽/$`) : null,
                dealBadge,
                h('span', { className: 'exp-row-cost', style: { marginLeft: 'auto' } }, money(deal.realUsd ?? account.spentUsd ?? 0))),
              closed ? null : h('div', null,
              h('div', { className: 'exp-acc-line' },
                `${t('accSpent')}: ${money(account.spentUsd ?? 0)}`
                + (deposited > 0 ? ` · ${t('accDeposited')}: ${money(deposited)} · ` : ''),
                deposited > 0 ? leftover : null),
              mult > 1 || deal.free === true
                ? h('div', { className: 'exp-hint', style: { marginTop: 6 } },
                  deal.free === true
                    ? t('accDealFreeLine')
                    : `${t('accDealLine')} ${money(account.spentUsd ?? 0)} → ${money(deal.realUsd ?? 0)} · ${t('accDealSaved')}: ${money(deal.savedUsd ?? 0)}`)
                : null,
              // Each model carries its own published allowance, so the plan's
              // value is stated per model rather than guessed as one number.
              perModel.length === 0 ? null : h('div', { className: 'exp-hint', style: { marginTop: 4 } },
                perModel
                  .slice(0, 8)
                  .map((entry) => `${compactModel(entry.model)} ×${formatMult(entry.mult)}`)
                  .join(' · ')),

              (account.limits ?? []).map((limit) => h('div', { key: limit.id, style: { marginTop: 8 } },
                h('div', { className: 'exp-hint' },
                  `${t('accLimit')}: ${money(limit.usd)} · `
                  + `${limit.kind === 'monthly' ? t('accLimitMonthly') : t('accLimitOnce')} · ${t('accLimitShared')} · `
                  + `${t('accRemaining')}: ${money(limit.remainingUsd)}`),
                h('div', { className: 'exp-bar-line' },
                  h('div', {
                    className: limit.share >= 1 ? 'exp-bar-fill warn' : limit.share >= 0.8 ? 'exp-bar-fill amber' : 'exp-bar-fill',
                    style: { width: `${Math.min(100, Math.round(limit.share * 100))}%` },
                  })))),
              models.length === 0 ? null : h('div', null,
                h('div', { className: 'exp-hint', style: { marginTop: 8 } }, t('accModelsTitle')),
                h('table', { className: 'exp-table exp-table-compact exp-acc-table' },
                  h('tbody', null, models.map((model) => h('tr', { key: model.model },
                    h('td', null, shortModel(model.model)),
                    h('td', { className: 'exp-num' }, formatInt(model.requests)),
                    h('td', { className: 'exp-num' }, `${share(model.usd)}%`),
                    h('td', { className: 'exp-num' }, money(model.usd)))))))));
          })));
      };

      return h('div', { className: 'exp-page' },
        h(TabsBar),
        h('div', { className: 'exp-head' },
          h('div', { className: 'exp-title' }, t('statsTitle')),
          h('div', { className: 'exp-sub' }, t('statsSubtitle')),
          h('div', { className: 'exp-actions' },
            h('div', { className: 'exp-switch', role: 'group', 'aria-label': t('currency') },
              h('button', {
                type: 'button', className: currency === 'rub' ? 'exp-switch-on' : 'exp-switch-off',
                onClick: () => setCurrency('rub'), 'aria-pressed': currency === 'rub',
              }, '₽'),
              h('button', {
                type: 'button', className: currency === 'usd' ? 'exp-switch-on' : 'exp-switch-off',
                onClick: () => setCurrency('usd'), 'aria-pressed': currency === 'usd',
              }, '$'),
              h('button', {
                type: 'button', className: currency === 'cny' ? 'exp-switch-on' : 'exp-switch-off',
                onClick: () => setCurrency('cny'), 'aria-pressed': currency === 'cny',
              }, '¥')),
            h('button', {
              type: 'button', className: 'exp-btn',
              onClick: () => { void load(); },
              disabled: status === 'loading',
            }, status === 'loading' ? t('loading') : t('refresh')))),
        status === 'error' ? h('div', { className: 'exp-error' }, `${t('error')}: ${error}`) : null,
        stale === true
          ? h('div', { className: 'exp-hint', style: { marginTop: -6, marginBottom: 8 } }, t('updatingNumbers'))
          : null,
        h('div', { style: { marginBottom: 14 } },
          h('div', { className: 'exp-subhead' },
            foldCaret('summary'),
            h('div', { className: 'exp-subtitle-sm' }, t('overallTitle')),
            h('span', { className: 'exp-hint' }, `${formatInt(totals.requests)} ${t('requestsShort').toLocaleLowerCase('ru')} · ${moneyFromUsd(totals.costUsd, fx, cny, currency)}`)),
          isFolded('summary') ? null : h('div', { className: 'exp-kpis' },
            h(Kpi, { label: t('avgRequest'), value: moneyFromUsd(extremes.avgUsd, fx, cny, currency), sub: `${formatInt(totals.requests)} ${t('requestsShort').toLocaleLowerCase('ru')}` }),
            h(Kpi, {
              label: t('maxRequest'),
              tone: 'max',
              value: moneyFromUsd(extremes.maxUsd, fx, cny, currency),
              sub: extremes.max === null ? undefined : `${formatDate(extremes.max.at)} · ${shortModel(extremes.max.model)}${extremes.max.title === null ? '' : ` · ${extremes.max.title}`}`,
            }),
            h(Kpi, {
              label: t('minRequest'),
              tone: 'min',
              value: moneyFromUsd(extremes.minUsd, fx, cny, currency),
              sub: extremes.min === null ? undefined : `${formatDate(extremes.min.at)} · ${shortModel(extremes.min.model)}`,
            }),
            h(Kpi, {
              label: t('cost'),
              value: moneyFromUsd(totals.costUsd, fx, cny, currency),
              sub: `${t('cacheHit')}: ${Math.round((totals.cacheHitRate ?? 0) * 100)}%`,
            }))),
        heatBlock(),
        accountsBlock(),
        h('div', { className: 'exp-stats-grid' },
          h('div', { className: 'exp-stats-col' },
            h('div', { className: 'exp-subhead' },
              foldCaret('models'),
              h('div', { className: 'exp-subtitle-sm' }, t('modelsTitle')),
              h('span', { className: 'exp-hint' }, `${(stats?.models ?? []).length}`)),
            isFolded('models') ? null : h('div', null,
            h('div', { className: 'exp-row exp-row-head exp-model-row' },
              h('span', { className: 'exp-chevron' }),
              h('span', { className: 'exp-row-name' }, t('model')),
              h('span', null, t('colRequests')),
              h('span', null, t('colCache')),
              h('span', null, t('colShare')),
              h('span', null, t('colAvg')),
              h('span', null, t('colCost'))),
            h('div', { className: 'exp-rows' }, (stats?.models ?? []).map((bucket) => {
              const open = expanded[bucket.model] === true;
              return h('div', { key: bucket.model, className: 'exp-group' },
                h('div', { className: 'exp-row exp-model-row', style: { cursor: 'pointer' }, onClick: () => setExpanded((previous) => ({ ...previous, [bucket.model]: open !== true })) },
                  h('span', { className: 'exp-chevron' }, open ? '▾' : '▸'),
                  h('span', { className: 'exp-row-name' }, shortModel(bucket.model)),
                  h('span', { className: 'exp-row-num' }, formatInt(bucket.requests)),
                  h('span', { className: 'exp-row-num' }, `${Math.round((bucket.cacheHitRate ?? 0) * 100)}%`),
                  h('span', { className: 'exp-row-num', title: t('shareOfSpend') }, `${Math.round(((bucket.costUsd ?? 0) / (totals.costUsd || 1)) * 100)}%`),
                  h('span', { className: 'exp-row-num', title: t('avgRequest') }, bucket.requests > 0 ? moneyFromUsd((bucket.costUsd ?? 0) / bucket.requests, fx, cny, currency) : '—'),
                  h('span', { className: 'exp-row-cost' }, moneyFromUsd(bucket.costUsd, fx, cny, currency))),
                open ? h('div', { className: 'exp-group-kids' }, bucket.sessions.map((member) => h('div', {
                  key: member.id,
                  className: 'exp-row exp-row-click',
                  onClick: () => { pickSession(member.id); },
                },
                h('span', { className: 'exp-row-name', style: { paddingLeft: 16 } }, member.title ?? member.id),
                h('span', { className: 'exp-row-num' }, formatInt(member.requests)),
                h('span', { className: 'exp-row-cost' }, moneyFromUsd(member.costUsd, fx, cny, currency))))) : null);
            }))),
            h('div', { className: 'exp-subhead' },
              foldCaret('sessions'),
              h('div', { className: 'exp-subtitle-sm' }, t('sessionsTitle')),
              h('span', { className: 'exp-hint' }, `${sorted.length}`),
              h('button', {
                type: 'button',
                className: showSubagents ? 'exp-chip-btn exp-chip-on' : 'exp-chip-btn',
                style: { marginLeft: 'auto' },
                onClick: () => setShowSubagents((previous) => previous !== true),
              }, showSubagents ? t('hideSubagents') : t('showSubagents'))),
            isFolded('sessions') ? null : h('div', null,
            h('div', { className: 'exp-toolbar' },
              h('input', {
                className: 'exp-input',
                style: { width: 150 },
                placeholder: t('searchLabel'),
                value: search,
                onChange: (event) => setSearch(event.target.value),
              }),
              sortChip('cost', t('sortCost')),
              sortChip('requests', t('modelRequests')),
              sortChip('avg', t('sortAvg')),
              sortChip('max', t('sortMax')),
              sortChip('activity', t('sortActivity')),
              sortChip('name', t('sortName'))),
            h('div', { className: 'exp-rows', style: { marginTop: 8 } },
              sorted.length === 0 ? h('div', { className: 'exp-empty' }, t('empty')) : sorted.map(sessionRow)))),
          h('div', { className: 'exp-stats-col' },
            h('div', { className: 'exp-subhead' },
              foldCaret('history'),
              h('div', { className: 'exp-subtitle-sm' }, t('historyTitle')),
              h('div', { className: 'exp-toolbar' },
                h('button', {
                  type: 'button',
                  className: historyMode === 'all' ? 'exp-chip-btn exp-chip-on' : 'exp-chip-btn',
                  onClick: () => setHistoryMode('all'),
                }, t('allSessions')),
                h('button', {
                  type: 'button',
                  className: historyMode === 'session' ? 'exp-chip-btn exp-chip-on' : 'exp-chip-btn',
                  onClick: () => setHistoryMode('session'),
                  disabled: selectedId === null,
                }, t('pickedSession'))),
              historyMode === 'session' && historyStatus === 'loading' ? h('span', { className: 'exp-hint' }, t('loading')) : null),
            isFolded('history') ? null : h('div', null,
              historyMode === 'all' ? allHistoryBlock() : historyBlock(),
              cacheAlerts.length === 0 ? null : h('div', null,
                h('div', { className: 'exp-subhead' }, h('div', { className: 'exp-subtitle-sm' }, t('cacheTitle'))),
                h('div', { className: 'exp-rows' }, cacheAlerts.map((alert, index) => h('div', {
                  key: `${alert.code}:${index}`,
                  className: `exp-warn exp-warn-${alert.severity}`,
                }, h('span', null, alert.code === 'cache-idle' ? t('cacheIdle') : t('prefixUnstable')),
                h('span', null, alert.text)))))))));
    }

    /**
     * The settings panel: budgets, cache hygiene, the journal, and the generated
     * provider patch. Every number here is advisory — nothing blocks a request.
     * @returns {object} the element.
     */
    function SettingsPanel() {
      const t = React.useContext(LocaleContext);
      const [currency] = useCurrency();
      const [loaded, setLoaded] = React.useState(null);
      const [summary, setSummary] = React.useState(null);
      const [form, setForm] = React.useState(null);
      /** Last persisted settings, so "revert" has a target that is not the draft. */
      const [saved, setSaved] = React.useState(null);
      const [patch, setPatch] = React.useState(null);
      const [state, setState] = React.useState('idle');
      const [note, setNote] = React.useState('');
      const [copied, setCopied] = React.useState(false);
      /** Generated settings prompt, shown as text until copied. */
      const [promptText, setPromptText] = React.useState('');
      const [promptCopied, setPromptCopied] = React.useState(false);
      const [instructionCopied, setInstructionCopied] = React.useState(false);
      /** Generated prompt that asks an agent to apply the maxTokens patch. */
      const [patchPrompt, setPatchPrompt] = React.useState('');
      const [patchPromptCopied, setPatchPromptCopied] = React.useState(false);
      /** Accounts document as edited here, plus the last saved copy and the catalogue. */
      const [accountsDoc, setAccountsDoc] = React.useState(null);
      const [accountsSaved, setAccountsSaved] = React.useState(null);
      const [accountsProviders, setAccountsProviders] = React.useState([]);
      const [accountsFiles, setAccountsFiles] = React.useState(null);
      const [accountsState, setAccountsState] = React.useState('idle');
      const [accountsNote, setAccountsNote] = React.useState('');
      /** Draft row for adding one custom rate to whichever account is being edited. */
      const [rateDraft, setRateDraft] = React.useState({ model: '', in: 0, out: 0, mult: 1, free: false });
      const alive = React.useRef(true);
      /** Latest Go limits payload; keeps the 30-second poll from re-fetching it. */
      const goUsageRef = React.useRef(null);
      /** Which sub-tab of the settings view is open: accounts or prompts-and-limits. */
      const [subTab, setSubTab] = React.useState('accounts');
      /** Folded account cards and the Go limits block, remembered between visits. */
      const [accountsFold, setAccountsFold] = React.useState(readAccountsFold);
      /** OpenCode Go's live limits payload, its loading state. */
      const [goUsage, setGoUsage] = React.useState(null);
      const [goState, setGoState] = React.useState('idle');

      React.useEffect(() => { rememberPreference(ACCOUNTS_FOLD_KEY, accountsFold); }, [accountsFold]);

      /** Pull OpenCode Go's limits from the host. */
      const loadGoUsage = React.useCallback(async (refresh = false) => {
        try {
          setGoState('loading');
          const response = await fetch(`${API}/go-usage${refresh ? '?refresh=1' : ''}`, { headers: { accept: 'application/json' } });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload = await response.json();
          if (!alive.current) return;
          goUsageRef.current = payload;
          setGoUsage(payload);
          setGoState(payload?.usage ? 'ready' : 'error');
        } catch (cause) {
          if (!alive.current) return;
          setGoState('error');
          setGoUsage((previous) => previous ?? { error: String(cause?.message ?? cause), usage: null, cycle: null });
        }
      }, []);

      /** Pull the settings document, the live summary, and the accounts document. */
      const load = React.useCallback(async () => {
        try {
          const [settingsResponse, summaryResponse, accountsResponse] = await Promise.all([
            fetch(`${API}/settings`, { headers: { accept: 'application/json' } }),
            fetch(`${API}/summary`, { headers: { accept: 'application/json' } }),
            fetch(`${API}/accounts`, { headers: { accept: 'application/json' } }),
          ]);
          if (!settingsResponse.ok || !summaryResponse.ok || !accountsResponse.ok) throw new Error('HTTP');
          const settingsPayload = await settingsResponse.json();
          const summaryPayload = await summaryResponse.json();
          const accountsPayload = await accountsResponse.json();
          if (!alive.current) return;
          setLoaded(settingsPayload);
          setSummary(summaryPayload);
          setSaved(settingsPayload.settings);
          setForm((previous) => previous ?? settingsPayload.settings);
          const document = { version: 1, accounts: {} };
          for (const account of accountsPayload.accounts ?? []) {
            document.accounts[account.id] = {
              id: account.id,
              title: account.title ?? account.id,
              note: account.note ?? '',
              plan: { ...(account.plan ?? { name: '', usdPerMonth: 0, renewDay: 0 }) },
              topUps: (account.topUps ?? []).map((entry) => ({ ...entry })),
              limits: (account.limits ?? []).map((entry) => ({ ...entry })),
              rates: { ...(account.rates ?? {}) },
              deal: {
                free: account.deal?.free === true,
                multiplier: Number(account.deal?.multiplier) || 0,
              },
            };
          }
          setAccountsProviders(accountsPayload.providers ?? []);
          setAccountsFiles(accountsPayload.files ?? null);
          setAccountsSaved(document);
          setAccountsDoc((previous) => previous ?? document);
          if ((accountsPayload.accounts ?? []).some((account) => account.id === 'opencode-go')
            && goUsageRef.current === null) void loadGoUsage();
        } catch (cause) {
          if (!alive.current) return;
          setNote(`${t('error')}: ${String(cause?.message ?? cause)}`);
        }
      }, [t, loadGoUsage]);

      React.useEffect(() => {
        alive.current = true;
        void load();
        const timer = window.setInterval(() => { void load(); }, 30000);
        return () => {
          alive.current = false;
          window.clearInterval(timer);
        };
      }, [load]);

      /** Patch one leaf of the editable copy. */
      const change = (branch, leaf, value) => {
        setForm((previous) => (previous === null ? previous : {
          ...previous,
          [branch]: { ...previous[branch], [leaf]: value },
        }));
      };

      /** Persist the edited copy. */
      const save = async () => {
        if (form === null) return;
        setState('saving');
        try {
          const response = await fetch(`${API}/settings`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json', origin: window.location.origin },
            body: JSON.stringify({ settings: form }),
          });
          const payload = await response.json();
          if (!response.ok) {
            setState('error');
            setNote(`${t('invalid')}: ${(payload?.errors ?? []).map((item) => item.field).join(', ')}`);
            return;
          }
          setState('saved');
          setNote('');
          setForm(payload.settings);
          setSaved(payload.settings);
          window.setTimeout(() => setState('idle'), 1500);
          await load();
        } catch (cause) {
          setState('error');
          setNote(`${t('saveFail')}: ${String(cause?.message ?? cause)}`);
        }
      };

      /**
       * Persist one section alone, so a half-edited form does not have to be right
       * everywhere before anything is saved.
       * @param {'budget'|'maxTokens'|'cache'|'log'} branch - the settings section.
       * @returns {Promise<void>} fulfillment after the write.
       */
      const saveBranch = async (branch) => {
        if (form === null) return;
        setState('saving');
        try {
          const response = await fetch(`${API}/settings`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json', origin: window.location.origin },
            body: JSON.stringify({ settings: { [branch]: form[branch] } }),
          });
          const payload = await response.json();
          if (!response.ok) {
            setState('error');
            setNote(`${t('invalid')}: ${(payload?.errors ?? []).map((item) => item.field).join(', ')}`);
            return;
          }
          setState('saved');
          setNote('');
          setForm(payload.settings);
          setSaved(payload.settings);
          window.setTimeout(() => setState('idle'), 1500);
          await load();
        } catch (cause) {
          setState('error');
          setNote(`${t('saveFail')}: ${String(cause?.message ?? cause)}`);
        }
      };

      /** Restore the last persisted values into the draft. */
      const revert = () => {
        if (saved !== null) setForm(saved);
        setNote('');
      };

      /**
       * Mutate one account of the accounts draft.
       * @param {string} id - provider prefix.
       * @param {(account: object) => object} mutate - returns the edited copy.
       * @returns {void}
       */
      const editAccount = (id, mutate) => {
        setAccountsDoc((previous) => {
          if (previous === null) return previous;
          const account = previous.accounts[id];
          if (account === undefined) return previous;
          return { ...previous, accounts: { ...previous.accounts, [id]: mutate({ ...account }) } };
        });
      };

      /**
       * Add one account from the provider catalogue.
       * @param {string} id - provider prefix.
       * @returns {void}
       */
      const addAccount = (id) => {
        if (id === '') return;
        setAccountsDoc((previous) => {
          if (previous === null || previous.accounts[id] !== undefined) return previous;
          const provider = accountsProviders.find((item) => item.id === id);
          return {
            ...previous,
            accounts: {
              ...previous.accounts,
              [id]: {
                id,
                title: provider?.name ?? id,
                note: '',
                plan: { name: '', usdPerMonth: 0, renewDay: 0 },
                topUps: [],
                limits: [],
                rates: {},
              },
            },
          };
        });
      };

      /**
       * Drop one account from the draft.
       * @param {string} id - provider prefix.
       * @returns {void}
       */
      const removeAccount = (id) => {
        setAccountsDoc((previous) => {
          if (previous === null) return previous;
          const next = { ...previous.accounts };
          delete next[id];
          return { ...previous, accounts: next };
        });
      };

      /** Change one field of one entry in an account's list. */
      const editEntry = (id, list, index, leaf, value) => {
        editAccount(id, (account) => ({
          ...account,
          [list]: account[list].map((entry, position) => (position === index ? { ...entry, [leaf]: value } : entry)),
        }));
      };

      /** Append one entry to an account's list. */
      const addEntry = (id, list, entry) => {
        editAccount(id, (account) => ({ ...account, [list]: [...account[list], entry] }));
      };

      /** Remove one entry from an account's list. */
      const removeEntry = (id, list, index) => {
        editAccount(id, (account) => ({ ...account, [list]: account[list].filter((_, position) => position !== index) }));
      };

      /**
       * Persist the accounts document.
       *
       * The whole map is sent, not a patch: a removed account has to disappear,
       * and the Host replaces the document as a whole for the same reason.
       * @returns {Promise<void>} fulfillment after the attempt.
       */
      const saveAccounts = async () => {
        if (accountsDoc === null) return;
        setAccountsState('saving');
        try {
          const response = await fetch(`${API}/accounts`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json', origin: window.location.origin },
            body: JSON.stringify(accountsDoc),
          });
          const payload = await response.json();
          if (!response.ok) {
            setAccountsState('error');
            setAccountsNote(`${t('invalid')}: ${(payload?.errors ?? []).map((item) => `${item.account}${item.field ? `.${item.field}` : ''}`).join(', ')}`);
            return;
          }
          setAccountsState('saved');
          setAccountsNote('');
          window.setTimeout(() => setAccountsState('idle'), 1500);
          await load();
        } catch (cause) {
          setAccountsState('error');
          setAccountsNote(`${t('saveFail')}: ${String(cause?.message ?? cause)}`);
        }
      };

      /** Fill the draft with the shipped defaults; Apply still has to be pressed. */
      const resetToDefaults = () => {
        if (loaded?.defaults === undefined) return;
        setForm(structuredClone(loaded.defaults));
        setNote(t('defaultsFilled'));
      };

      /** Ask the Host for the provider patch text. */
      const generate = async () => {
        setState('patch');
        try {
          const response = await fetch(`${API}/max-tokens-patch`, { headers: { accept: 'application/json' } });
          const payload = await response.json();
          if (!alive.current) return;
          setPatch(payload);
        } catch (cause) {
          setNote(`${t('error')}: ${String(cause?.message ?? cause)}`);
        } finally {
          setState('idle');
        }
      };

      /** Copy the generated diff. */
      const copy = async () => {
        try {
          await navigator.clipboard.writeText(patch?.diff ?? patch?.snippet ?? '');
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      };

      /**
       * Build a paste-ready prompt that states the current policy in words.
       *
       * It is text only — the plugin never injects it into a request, because
       * that would cost tokens on every call.
       * @returns {void}
       */
      const generatePrompt = () => {
        if (form === null) return;
        const lines = [
          `# ${t('settingsTitle')}`,
          t('promptIntro'),
          '',
          `- ${t('budgetTitle')}: ${t('dayBudget')} ${form.budget.dailyUsd}, ${t('monthBudget')} ${form.budget.monthlyUsd}, ${t('warnAt')} ${form.budget.warnAtPercent}%, ${t('softStop')}: ${form.budget.softStop ? 'on' : 'off'}`,
          `- ${t('maxTokensTitle')}: ${t('taskChat')} ${form.maxTokens.chat}, ${t('taskExtract')} ${form.maxTokens.extract}, ${t('taskCode')} ${form.maxTokens.code}, ${t('taskAgent')} ${form.maxTokens.agent}`,
          `- ${t('cacheTitle')}: ${t('cacheWarnBelow')} ${Math.round(form.cache.warnHitRateBelow * 100)}%, ${t('cacheStreak')} ${form.cache.warnPrefixZeroStreak}, ${t('cacheTtl')} ${form.cache.ttlHours}, ${t('cacheMinInput')} ${form.cache.minInputTokens}`,
          `- ${t('journalTitle')}: ${form.log.enabled ? 'on' : 'off'}, ${t('journalKeep')} ${form.log.keepLines}`,
          '',
          `- ${t('hintBudget')}`,
          `- ${t('hintOutput')}`,
          `- ${t('hintHitRate')}`,
          `- ${t('hintStreak')}`,
          `- ${t('hintTtl')}`,
          `- ${t('hintMinInput')}`,
          '',
          t('promptRules'),
          '',
        ];
        setPromptText(lines.join('\n'));
        setPromptCopied(false);
      };

      /** Copy the generated prompt. */
      const copyPrompt = async () => {
        try {
          await navigator.clipboard.writeText(promptText);
          setPromptCopied(true);
          window.setTimeout(() => setPromptCopied(false), 1500);
        } catch {
          setPromptCopied(false);
        }
      };

      /** Copy the economy-mode instruction. */
      const copyInstruction = async () => {
        try {
          await navigator.clipboard.writeText(loaded?.instruction ?? '');
          setInstructionCopied(true);
          window.setTimeout(() => setInstructionCopied(false), 1500);
        } catch {
          setInstructionCopied(false);
        }
      };

      /**
       * Build the request that asks an agent to apply the maxTokens patch.
       *
       * The patch cannot be scoped to one chat: the provider config is global, so
       * the only honest per-chat path is a request the user pastes into one chat.
       * @returns {void}
       */
      const generatePatchPrompt = () => {
        if (patch === null) return;
        const lines = [
          `Примени патч maxTokens для DSH-профиля.`,
          '',
          patch.available === true
            ? `Запись: ${patch.target?.entryId ?? '—'} (${patch.target?.name ?? ''}), потолок ${patch.ceiling} токенов.`
            : 'Запись провайдера не найдена — используй сниппет ниже.',
          '',
          'Файл: ~/.dsh/profiles/desktop/cordis.patch.yml',
          'Действуй точечно: не меняй другие настройки, не перезаписывай файл целиком, сохрани отступы YAML.',
          'После правки скажи, что именно изменил; применение — перезапуск DSH (пользователь сделает сам).',
          '',
          'Diff:',
          patch.diff !== '' ? patch.diff : patch.snippet,
        ];
        setPatchPrompt(lines.join('\n'));
        setPatchPromptCopied(false);
      };

      /** Copy the generated patch request. */
      const copyPatchPrompt = async () => {
        try {
          await navigator.clipboard.writeText(patchPrompt);
          setPatchPromptCopied(true);
          window.setTimeout(() => setPatchPromptCopied(false), 1500);
        } catch {
          setPatchPromptCopied(false);
        }
      };

      /**
       * Flip the master switch immediately.
       *
       * Editors keep their values: disabling only stops the rules from acting, so
       * monitoring and the journal keep running.
       * @returns {Promise<void>} fulfillment after the write.
       */
      const toggleEnabled = async () => {
        if (form === null) return;
        const next = form.enabled !== true;
        setState('saving');
        try {
          const response = await fetch(`${API}/settings`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json', origin: window.location.origin },
            body: JSON.stringify({ settings: { enabled: next } }),
          });
          const payload = await response.json();
          if (!response.ok) {
            setState('error');
            setNote(`${t('invalid')}: ${(payload?.errors ?? []).map((item) => item.field).join(', ')}`);
            return;
          }
          setForm(payload.settings);
          setSaved(payload.settings);
          setState('idle');
          await load();
        } catch (cause) {
          setState('error');
          setNote(`${t('saveFail')}: ${String(cause?.message ?? cause)}`);
        }
      };

      const fx = summary?.fxToday?.rate ?? 0;
      const cny = summary?.cnyPerUsd ?? 0;
      const percentOf = (value) => (value === undefined ? 0 : Math.max(0, Math.min(100 * (value / 100), 100)));
      const barClass = (value) => (value >= 100 ? 'exp-bar-fill warn' : value >= 80 ? 'exp-bar-fill amber' : 'exp-bar-fill');
      const warnings = summary?.warnings ?? [];
      const editable = form;
      const field = (label, value, onChange, step) => h('div', { className: 'exp-field' },
        h('label', null, label),
        h('input', {
          className: 'exp-input', type: 'number', step: step ?? '1', value,
          onChange: (event) => onChange(Number(event.target.value)),
        }));
      const check = (label, checked, onChange) => h('label', { className: 'exp-check' },
        h('input', { type: 'checkbox', checked, onChange: (event) => onChange(event.target.checked) }),
        h('span', null, label));
      /** A compact number input for the account rows. */
      const num = (value, onChange, step, width) => h('input', {
        className: 'exp-input',
        type: 'number',
        step: step ?? '1',
        style: width === undefined ? undefined : { width },
        value: value ?? 0,
        onChange: (event) => onChange(Number(event.target.value)),
      });
      /** A compact text input for the account rows. */
      const text = (value, onChange, placeholder, width, list) => h('input', {
        className: 'exp-input',
        type: 'text',
        ...(list === undefined ? {} : { list }),
        style: width === undefined ? undefined : { width },
        placeholder,
        value: value ?? '',
        onChange: (event) => onChange(event.target.value),
      });
      /** A date input, which the browser keeps as `YYYY-MM-DD`. */
      const date = (value, onChange) => h('input', {
        className: 'exp-input',
        type: 'date',
        value: value ?? '',
        onChange: (event) => onChange(event.target.value),
      });

      /** Whether an account card or the Go limits block is folded. */
      const isAccFolded = (key, closedByDefault = false) => {
        const value = accountsFold[key];
        return value === undefined ? closedByDefault : value === true;
      };
      const toggleAccFold = (key, closedByDefault = false) => {
        setAccountsFold((previous) => {
          const next = { ...previous };
          const current = previous[key] === undefined ? closedByDefault : previous[key] === true;
          if (!current === closedByDefault) delete next[key];
          else next[key] = !current;
          return next;
        });
      };
      const accCaret = (key, closedByDefault = false) => h('button', {
        type: 'button',
        className: 'exp-fold-btn',
        title: isAccFolded(key, closedByDefault) ? t('foldOpen') : t('foldClose'),
        'aria-label': isAccFolded(key, closedByDefault) ? t('foldOpen') : t('foldClose'),
        'aria-expanded': !isAccFolded(key, closedByDefault),
        onClick: () => { toggleAccFold(key, closedByDefault); },
      }, h('span', { className: 'exp-chevron' }, isAccFolded(key, closedByDefault) ? '▸' : '▾'));

      /** Draw the OpenCode Go limits block from the live payload. */
      const renderGoPanel = () => {
        const closed = isAccFolded('go');
        const usage = goUsage?.usage ?? null;
        const cycle = goUsage?.cycle ?? null;
        const baseError = goUsage?.error === 'no-key'
          ? t('goNoKey')
          : goUsage?.error
            ? `${t('goError')} (${String(goUsage.error)})`
            : t('goError');
        const pctOf = (window) => (window !== null && window !== undefined && typeof window.percent === 'number' ? window.percent : null);
        const pctLabel = (value) => (value === null ? '—' : `${Math.round(value)} %`);
        const resetText = (window) => {
          const at = Date.parse(String(window?.resetsAt ?? ''));
          if (!Number.isFinite(at)) return '';
          return dayKey(at) === dayKey(Date.now()) ? shortTimeText(at) : shortDayText(at);
        };
        const tile = (key, window, label, reset) => {
          const value = pctOf(window);
          return h('div', { key, className: 'exp-go-tile' },
            h('div', { className: 'exp-go-tile-top' },
              h('span', { className: 'exp-go-tile-label' }, label),
              h('span', { className: 'exp-go-tile-value' }, pctLabel(value))),
            h('div', { className: 'exp-bar-line' },
              h('div', {
                className: value === null ? 'exp-bar-fill' : barClass(Math.max(0, Math.min(100, value))),
                style: { width: `${value === null ? 0 : Math.max(0, Math.min(100, value))}%` },
              })),
            reset === '' ? null : h('div', { className: 'exp-go-tile-sub' }, `${t('goValidUntil')} ${reset}`));
        };
        const chart = () => {
          const series = cycle?.series ?? [];
          if (series.length < 2) return null;
          const W = 520;
          const H = 170;
          const L = 34;
          const R = 12;
          const T = 12;
          const B = 22;
          const xMin = cycle.startAt;
          const xMax = cycle.endAt;
          const maxVal = Math.max(120, Math.ceil(Math.max(100, cycle.forecastPercent ?? 0, cycle.percent ?? 0) / 50) * 50);
          const x = (at) => L + ((Math.max(xMin, Math.min(xMax, at)) - xMin) / Math.max(1, xMax - xMin)) * (W - L - R);
          const y = (value) => T + (1 - Math.max(0, Math.min(maxVal, value)) / maxVal) * (H - T - B);
          const line = (field) => series
            .filter((point) => point[field] !== null && point[field] !== undefined)
            .map((point) => `${x(point.at).toFixed(1)},${y(point[field]).toFixed(1)}`)
            .join(' ');
          const usagePts = line('usage');
          const forecastPts = line('forecast');
          const todayPt = [...series].reverse().find((point) => point.usage !== null && point.usage !== undefined);
          const ticks = [
            { at: xMin, label: shortDayText(xMin), anchor: 'start' },
            { at: todayPt?.at ?? Date.now(), label: shortDayText(todayPt?.at ?? Date.now()), anchor: 'middle' },
            { at: xMax, label: shortDayText(xMax), anchor: 'end' },
          ];
          return h('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t('goTitle') },
            h('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), stroke: 'var(--dsw-alias-border-l1)', strokeWidth: 1 }),
            h('line', { x1: L, x2: W - R, y1: y(100), y2: y(100), className: 'exp-go-limit' }),
            h('text', { x: W - R, y: y(100) - 4, textAnchor: 'end', className: 'exp-go-axis' }, t('goLimit')),
            h('text', { x: L - 4, y: y(100) + 3, textAnchor: 'end', className: 'exp-go-axis' }, '100 %'),
            h('text', { x: L - 4, y: y(0) + 3, textAnchor: 'end', className: 'exp-go-axis' }, '0 %'),
            usagePts === '' ? null : h('polyline', { points: usagePts, className: 'exp-go-use' }),
            forecastPts === '' ? null : h('polyline', { points: forecastPts, className: 'exp-go-forecast' }),
            todayPt === undefined ? null : h('circle', { cx: x(todayPt.at), cy: y(todayPt.usage), r: 3, className: 'exp-go-dot' }),
            ticks.map((tick, index) => h('text', {
              key: `tick-${index}`, x: x(tick.at), y: H - 6, textAnchor: tick.anchor, className: 'exp-go-axis',
            }, tick.label)));
        };
        const body = goUsage === null
          ? (goState === 'loading' ? h('div', { className: 'exp-hint', style: { marginTop: 8 } }, t('goLoading')) : null)
          : usage === null
            ? h('div', { className: 'exp-hint', style: { marginTop: 8 } }, baseError)
            : h('div', null,
              h('div', { className: 'exp-go-grid' },
                h('div', { className: 'exp-go-big' },
                  h('div', { className: 'exp-go-caption' }, t('goMonthUsed')),
                  h('div', { className: 'exp-go-pct' }, pctLabel(pctOf(usage.monthly))),
                  cycle === null ? null : h('div', { className: 'exp-go-caption' }, `${t('goValidUntil')} ${shortDayText(cycle.endAt)}`)),
                h('div', { className: 'exp-go-chart' }, chart())),
              cycle === null
                ? null
                : h('div', { className: 'exp-hint', style: { marginTop: 8 } },
                  `${t('goCurrentPace')}: `,
                  h('span', { className: 'exp-go-pace' }, `${Math.round(cycle.forecastPercent)} %`),
                  ` · ${t('goAvg')} ${cycle.avgPerDay.toFixed(1)} % ${t('goPerDay')}`),
              h('div', { className: 'exp-go-minis' },
                tile('rolling', usage.rolling, t('goRolling'), resetText(usage.rolling)),
                tile('weekly', usage.weekly, t('goWeekly'), resetText(usage.weekly)),
                tile('monthly', usage.monthly, t('goMonthly'), resetText(usage.monthly)),
                h('div', { key: 'balance', className: 'exp-go-tile exp-go-tile-small' },
                  h('div', { className: 'exp-go-tile-top' },
                    h('span', { className: 'exp-go-tile-label' }, t('goBalance')),
                    h('span', { className: 'exp-go-tile-value' }, moneyFromUsd(goUsage.balanceUsd ?? 0, fx, cny, currency))),
                  h('div', { className: 'exp-go-tile-sub' }, t('goNoBalance')))),
              h('div', { className: 'exp-go-foot' },
                goUsage.error ? `${baseError} · ` : '',
                `${t('goUpdated')}: ${shortDayText(goUsage.updatedAt ?? Date.now())} ${shortTimeText(goUsage.updatedAt ?? Date.now())}`));
        return h('div', { className: 'exp-go-card' },
          h('div', { className: 'exp-go-head' },
            accCaret('go'),
            h('span', { className: 'exp-go-title' }, t('goTitle')),
            h('span', { className: 'exp-go-foot', style: { marginTop: 0 } },
              h('span', { style: { color: 'var(--dsw-alias-state-success-primary)' } }, `● ${t('goUsageLegend')}`),
              '  ',
              h('span', { className: 'exp-go-pace' }, `┄ ${t('goForecast')}`)),
            h('button', {
              type: 'button', className: 'exp-btn exp-btn-sm', style: { marginLeft: 'auto' },
              disabled: goState === 'loading',
              onClick: () => { void loadGoUsage(true); },
            }, t('goRefresh'))),
          closed ? null : body);
      };

      return h('div', { className: 'exp-page' },
        h(TabsBar),
        h('div', { className: 'exp-head' },
          h('div', { className: 'exp-title' }, t('settingsTitle')),
          h('div', { className: 'exp-sub' }, t('settingsSubtitle')),
          h('div', { className: 'exp-actions' },
            note === '' ? null : h('span', { className: 'exp-hint' }, note),
            h('button', {
              type: 'button', className: editable?.enabled === true ? 'exp-btn exp-btn-ghost' : 'exp-btn exp-btn-primary',
              onClick: () => { void toggleEnabled(); },
              disabled: editable === null || state === 'saving',
              title: t('toggleHint'),
            }, editable?.enabled === true ? t('disableAll') : t('enableAll')),
            h('button', {
              type: 'button', className: 'exp-btn',
              onClick: revert,
              disabled: saved === null,
              title: t('revertHint'),
            }, t('revert')),
            h('button', {
              type: 'button', className: 'exp-btn exp-btn-ghost',
              onClick: resetToDefaults,
              disabled: loaded?.defaults === undefined,
              title: t('defaultsHint'),
            }, t('resetDefaults')),
            h('button', {
              type: 'button', className: 'exp-btn exp-btn-primary',
              onClick: () => { void save(); },
              disabled: editable === null || state === 'saving',
            }, state === 'saving' ? t('saving') : state === 'saved' ? t('saved') : t('applyAll')),
            h('button', {
              type: 'button', className: 'exp-btn',
              onClick: () => { void load(); },
            }, t('refresh')))),
        loaded === null || editable === null
          ? h('div', { className: 'exp-empty' }, t('loading'))
          : h('div', null,
            h('div', { className: 'exp-tabs exp-tabs-sub', role: 'tablist' },
              [['accounts', t('subTabAccounts')], ['prompts', t('subTabPrompts')]].map(([id, label]) => h('button', {
                key: id,
                type: 'button',
                role: 'tab',
                className: subTab === id ? 'exp-tab exp-tab-on' : 'exp-tab',
                'aria-selected': subTab === id,
                onClick: () => setSubTab(id),
              }, label))),
            editable.enabled === true
              ? h('div', { className: 'exp-note' }, t('effectLegend'))
              : h('div', { className: 'exp-error' }, t('disabledBanner')),
            subTab === 'accounts' ? null : h('div', { className: 'exp-settings-section' },
              h('div', { className: 'exp-subhead' }, h('div', { className: 'exp-subtitle-sm' }, t('budgetTitle')),
                loaded.reset === true ? h('span', { className: 'exp-badge exp-badge-warn' }, t('invalid')) : null,
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm', style: { marginLeft: 'auto' },
                  onClick: () => { void saveBranch('budget'); },
                  disabled: state === 'saving',
                }, t('applySection'))),
              h('div', { className: 'exp-fields' },
                field(t('dayBudget'), editable.budget.dailyUsd, (value) => change('budget', 'dailyUsd', value), '0.5'),
                field(t('monthBudget'), editable.budget.monthlyUsd, (value) => change('budget', 'monthlyUsd', value), '1'),
                field(t('warnAt'), editable.budget.warnAtPercent, (value) => change('budget', 'warnAtPercent', value)),
                h('div', { className: 'exp-check', style: { alignSelf: 'end', paddingBottom: 6 } },
                  check(t('softStop'), editable.budget.softStop, (value) => change('budget', 'softStop', value)))),
              summary === null ? null : h('div', { style: { marginTop: 12 } },
                h('div', { className: 'exp-hint' },
                  `${t('spentToday')}: ${moneyFromUsd(summary.todayUsd, fx, cny, currency)} `
                  + `(${summary.dailyPercent.toFixed(0)}%) · ${t('forecast')} ${moneyFromUsd(summary.todayProjectedUsd, fx, cny, currency)}`),
                h('div', { className: 'exp-bar-line' }, h('div', { className: barClass(summary.dailyPercent), style: { width: `${percentOf(summary.dailyPercent)}%` } })),
                h('div', { className: 'exp-hint', style: { marginTop: 8 } },
                  `${t('spentMonth')}: ${moneyFromUsd(summary.monthUsd, fx, cny, currency)} `
                  + `(${summary.monthlyPercent.toFixed(0)}%) · ${t('forecast')} ${moneyFromUsd(summary.monthProjectedUsd, fx, cny, currency)}`),
                h('div', { className: 'exp-bar-line' }, h('div', { className: barClass(summary.monthlyPercent), style: { width: `${percentOf(summary.monthlyPercent)}%` } })),
                h('div', { className: 'exp-hint', style: { marginTop: 8 } },
                  `${t('expensiveHour')}: ${summary.expensiveHour === null ? '—' : `${String(summary.expensiveHour.hour).padStart(2, '0')}:00`}`
                  + (summary.topSessions.length === 0 ? '' : ` · ${t('topSessions')}: ${summary.topSessions.map((item) => `${item.title ?? item.id} (${moneyFromUsd(item.costUsd, fx, cny, currency)})`).join(', ')}`))),
                h('div', { className: 'exp-hint', style: { marginTop: 8 } }, t('hintBudget'))),
            subTab === 'prompts' ? null : h('div', { className: 'exp-settings-section' },
              h('div', { className: 'exp-subhead' },
                h('div', { className: 'exp-subtitle-sm' }, t('accountsTitle')),
                accountsNote === '' ? null : h('span', { className: 'exp-hint' }, accountsNote),
                accountsFiles?.accounts === undefined ? null : h('span', { className: 'exp-hint' }, accountsFiles.accounts),
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm', style: { marginLeft: 'auto' },
                  onClick: () => { void saveAccounts(); },
                  disabled: accountsDoc === null || accountsState === 'saving',
                }, accountsState === 'saving' ? t('saving') : accountsState === 'saved' ? t('accSaved') : t('accSave'))),
              h('div', { className: 'exp-hint', style: { marginBottom: 8 } }, t('accountsHint')),
              accountsDoc === null
                ? h('div', { className: 'exp-empty' }, t('loading'))
                : h('div', null,
                  Object.keys(accountsDoc.accounts).length === 0
                    ? h('div', { className: 'exp-hint' }, t('accEmpty'))
                    : null,
                  Object.values(accountsDoc.accounts).map((account) => {
                    const provider = accountsProviders.find((item) => item.id === account.id);
                    const models = provider?.models ?? [];
                    const rateModels = Object.keys(account.rates ?? {});
                    const cardKey = `acc:${account.id}`;
                    const closed = isAccFolded(cardKey, true);
                    return h('div', { key: account.id, className: 'exp-acc-card' },
                      h('div', { className: 'exp-acc-head' },
                        accCaret(cardKey, true),
                        text(account.title, (value) => editAccount(account.id, (current) => ({ ...current, title: value })), t('accTitleField'), 160),
                        h('span', { className: 'exp-hint' }, account.id),
                        h('button', {
                          type: 'button', className: 'exp-btn exp-btn-sm', style: { marginLeft: 'auto' },
                          onClick: () => removeAccount(account.id),
                        }, t('accRemove'))),
                      closed ? null : h('div', null,
                      h('div', { className: 'exp-acc-line', style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' } },
                        h('span', { className: 'exp-hint' }, t('accPlan')),
                        text(account.plan.name, (value) => editAccount(account.id, (current) => ({ ...current, plan: { ...current.plan, name: value } })), t('accPlanName'), 100),
                        num(account.plan.usdPerMonth, (value) => editAccount(account.id, (current) => ({ ...current, plan: { ...current.plan, usdPerMonth: value } })), '1', 74),
                        h('span', { className: 'exp-hint' }, t('accPlanMonth')),
                        num(account.plan.renewDay, (value) => editAccount(account.id, (current) => ({ ...current, plan: { ...current.plan, renewDay: value } })), '1', 64),
                        h('span', { className: 'exp-hint' }, t('accRenewDay'))),
                      h('div', { className: 'exp-acc-line', style: { display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 } },
                        h('span', { className: 'exp-hint' }, t('accDealMult')),
                        num(account.deal?.multiplier ?? 0, (value) => editAccount(account.id, (current) => ({
                          ...current,
                          deal: { free: current.deal?.free === true, multiplier: value },
                        })), '0.5', 80),
                        check(t('accDealFree'), account.deal?.free === true, (checked) => editAccount(account.id, (current) => ({
                          ...current,
                          deal: { free: checked, multiplier: current.deal?.multiplier ?? 0 },
                        }))),
                        h('span', { className: 'exp-hint', style: { flexBasis: '100%' } }, t('accDealHint'))),
                      h('div', { className: 'exp-hint', style: { marginTop: 10 } }, t('accTopUps')),
                      account.topUps.map((entry, index) => h('div', { key: `top-${index}`, className: 'exp-acc-row' },
                        date(entry.at, (value) => editEntry(account.id, 'topUps', index, 'at', value)),
                        text(entry.note, (value) => editEntry(account.id, 'topUps', index, 'note', value), t('accNote')),
                        num(entry.usd, (value) => editEntry(account.id, 'topUps', index, 'usd', value), '0.5', 70),
                        num(entry.rub, (value) => editEntry(account.id, 'topUps', index, 'rub', value), '1', 90),
                        h('select', {
                          className: 'exp-input', value: entry.kind,
                          onChange: (event) => editEntry(account.id, 'topUps', index, 'kind', event.target.value),
                        },
                        h('option', { value: 'tokens' }, t('accKindTokens')),
                        h('option', { value: 'subscription' }, t('accKindSubscription'))),
                        h('span', { className: 'exp-hint' }, entry.kind === 'subscription' ? t('accPlan') : ''),
                        h('button', {
                          type: 'button', className: 'exp-btn exp-btn-sm',
                          onClick: () => removeEntry(account.id, 'topUps', index),
                        }, '×'))),
                      h('button', {
                        type: 'button', className: 'exp-btn exp-btn-sm', style: { marginTop: 6 },
                        onClick: () => addEntry(account.id, 'topUps', { at: dayKey(Date.now()), usd: 0, rub: 0, kind: 'tokens', note: '' }),
                      }, t('accAddTopUp')),
                      h('div', { className: 'exp-hint', style: { marginTop: 10 } }, t('accLimits')),
                      account.limits.map((entry, index) => h('div', { key: `limit-${index}`, className: 'exp-acc-row exp-acc-row-limit' },
                        num(entry.usd, (value) => editEntry(account.id, 'limits', index, 'usd', value), '1', 110),
                        h('select', {
                          className: 'exp-input', value: entry.kind,
                          onChange: (event) => editEntry(account.id, 'limits', index, 'kind', event.target.value),
                        },
                        h('option', { value: 'once' }, t('accLimitOnce')),
                        h('option', { value: 'monthly' }, t('accLimitMonthly'))),
                        text(entry.note, (value) => editEntry(account.id, 'limits', index, 'note', value), t('accLimitShared')),
                        h('button', {
                          type: 'button', className: 'exp-btn exp-btn-sm',
                          onClick: () => removeEntry(account.id, 'limits', index),
                        }, '×'))),
                      h('button', {
                        type: 'button', className: 'exp-btn exp-btn-sm', style: { marginTop: 6 },
                        onClick: () => addEntry(account.id, 'limits', { usd: 0, kind: 'once', note: '' }),
                      }, t('accAddLimit')),
                      h('div', { className: 'exp-hint', style: { marginTop: 10 } }, t('accRates')),
                      rateModels.map((model) => h('div', { key: `rate-${model}`, className: 'exp-acc-row exp-acc-row-rate' },
                        h('span', { className: 'exp-hint', style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, model),
                        num(account.rates[model]?.in, (value) => editAccount(account.id, (current) => ({
                          ...current,
                          rates: { ...current.rates, [model]: { ...current.rates[model], in: value } },
                        })), '0.01', 84),
                        num(account.rates[model]?.out, (value) => editAccount(account.id, (current) => ({
                          ...current,
                          rates: { ...current.rates, [model]: { ...current.rates[model], out: value } },
                        })), '0.01', 84),
                        num(account.rates[model]?.mult, (value) => editAccount(account.id, (current) => ({
                          ...current,
                          rates: { ...current.rates, [model]: { ...current.rates[model], mult: value } },
                        })), '0.5', 72),
                        check('', account.rates[model]?.free === true, (checked) => editAccount(account.id, (current) => ({
                          ...current,
                          rates: { ...current.rates, [model]: { ...current.rates[model], free: checked } },
                        }))),
                        h('button', {
                          type: 'button', className: 'exp-btn exp-btn-sm',
                          onClick: () => editAccount(account.id, (current) => {
                            const next = { ...current.rates };
                            delete next[model];
                            return { ...current, rates: next };
                          }),
                        }, '×'))),
                      h('div', { className: 'exp-acc-row exp-acc-row-rate', style: { marginTop: 6 } },
                        text(rateDraft.model, (value) => setRateDraft((previous) => ({ ...previous, model: value })), t('accAddRate'), undefined, `acc-models-${account.id}`),
                        num(rateDraft.in, (value) => setRateDraft((previous) => ({ ...previous, in: value })), '0.01', 84),
                        num(rateDraft.out, (value) => setRateDraft((previous) => ({ ...previous, out: value })), '0.01', 84),
                        num(rateDraft.mult, (value) => setRateDraft((previous) => ({ ...previous, mult: value })), '0.5', 72),
                        check('', rateDraft.free === true, (checked) => setRateDraft((previous) => ({ ...previous, free: checked }))),
                        h('button', {
                          type: 'button', className: 'exp-btn exp-btn-sm',
                          onClick: () => {
                            const model = rateDraft.model.trim();
                            if (model === '') return;
                            editAccount(account.id, (current) => ({
                              ...current,
                              rates: {
                                ...current.rates,
                                [model]: {
                                  in: rateDraft.in,
                                  out: rateDraft.out,
                                  ...(rateDraft.mult > 0 ? { mult: rateDraft.mult } : {}),
                                  ...(rateDraft.free === true ? { free: true } : {}),
                                },
                              },
                            }));
                            setRateDraft({ model: '', in: 0, out: 0, mult: 1, free: false });
                          },
                        }, '+')),
                      h('datalist', { id: `acc-models-${account.id}` },
                        models.map((model) => h('option', { key: model, value: model }))),
                      h('div', { className: 'exp-hint', style: { marginTop: 6 } }, t('accRatesHint'))));
                  }),
                  h('div', { className: 'exp-toolbar', style: { marginTop: 10 } },
                    h('select', {
                      className: 'exp-input',
                      style: { maxWidth: 320 },
                      value: '',
                      onChange: (event) => addAccount(event.target.value),
                    },
                    h('option', { value: '' }, t('accAdd')),
                    accountsProviders
                      .filter((provider) => accountsDoc.accounts[provider.id] === undefined)
                      .map((provider) => h('option', { key: provider.id, value: provider.id }, `${provider.name} (${provider.id})`)))))),
            subTab === 'accounts' && accountsDoc?.accounts?.['opencode-go'] !== undefined ? renderGoPanel() : null,
            subTab === 'accounts' ? null : h('div', { className: 'exp-settings-section' },
              h('div', { className: 'exp-subhead' }, h('div', { className: 'exp-subtitle-sm' }, t('maxTokensTitle')),
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm', style: { marginLeft: 'auto' },
                  onClick: () => { void saveBranch('maxTokens'); },
                  disabled: state === 'saving',
                }, t('applySection'))),
              h('div', { className: 'exp-hint', style: { marginBottom: 8 } }, t('maxTokensHint')),
              h('div', { className: 'exp-fields' },
                field(t('taskChat'), editable.maxTokens.chat, (value) => change('maxTokens', 'chat', value), '100'),
                field(t('taskExtract'), editable.maxTokens.extract, (value) => change('maxTokens', 'extract', value), '100'),
                field(t('taskCode'), editable.maxTokens.code, (value) => change('maxTokens', 'code', value), '100'),
                field(t('taskAgent'), editable.maxTokens.agent, (value) => change('maxTokens', 'agent', value), '100')),
              h('div', { className: 'exp-hint', style: { marginTop: 8 } }, t('hintOutput'))),
            subTab === 'accounts' ? null : h('div', { className: 'exp-settings-section' },
              h('div', { className: 'exp-subhead' }, h('div', { className: 'exp-subtitle-sm' }, t('cacheTitle')),
                summary === null ? null : h('span', {
                  className: summary.cacheHitRate >= editable.cache.warnHitRateBelow ? 'exp-badge exp-badge-ok' : 'exp-badge exp-badge-warn',
                }, `${t('cacheToday')}: ${Math.round(summary.cacheHitRate * 100)}%`),
                summary === null ? null : h('span', { className: 'exp-badge' }, `${t('cacheWeek')}: ${Math.round(summary.cacheHitRateWeek * 100)}%`),
                summary === null ? null : h('span', { className: 'exp-hint' }, `${t('cachedPrefix')}: ${formatTokens(summary.avgCachedPrefixTokens)}`),
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm', style: { marginLeft: 'auto' },
                  onClick: () => { void saveBranch('cache'); },
                  disabled: state === 'saving',
                }, t('applySection'))),
              h('div', { className: 'exp-checks' },
                check(t('cacheTrack'), editable.cache.track, (value) => change('cache', 'track', value))),
              h('div', { className: 'exp-fields', style: { marginTop: 10 } },
                field(t('cacheWarnBelow'), Math.round(editable.cache.warnHitRateBelow * 100), (value) => change('cache', 'warnHitRateBelow', Math.max(0, Math.min(100, value)) / 100)),
                field(t('cacheStreak'), editable.cache.warnPrefixZeroStreak, (value) => change('cache', 'warnPrefixZeroStreak', value)),
                field(t('cacheTtl'), editable.cache.ttlHours, (value) => change('cache', 'ttlHours', value), '0.5'),
                field(t('cacheMinInput'), editable.cache.minInputTokens, (value) => change('cache', 'minInputTokens', value), '100')),
              h('div', { className: 'exp-hint', style: { marginTop: 8 } }, t('hintHitRate')),
              h('div', { className: 'exp-hint', style: { marginTop: 4 } }, t('hintStreak')),
              h('div', { className: 'exp-hint', style: { marginTop: 4 } }, t('hintTtl')),
              h('div', { className: 'exp-hint', style: { marginTop: 4 } }, t('hintMinInput'))),
            subTab === 'accounts' ? null : h('div', { className: 'exp-settings-section' },
              h('div', { className: 'exp-subhead' }, h('div', { className: 'exp-subtitle-sm' }, t('journalTitle')),
                loaded.files === undefined ? null : h('span', { className: 'exp-hint' }, loaded.files.promptPath),
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm', style: { marginLeft: 'auto' },
                  onClick: () => { void saveBranch('log'); },
                  disabled: state === 'saving',
                }, t('applySection'))),
              h('div', { className: 'exp-checks', style: { marginBottom: 8 } },
                check(t('journalEnabled'), editable.log.enabled, (value) => change('log', 'enabled', value))),
              h('div', { className: 'exp-fields' },
                field(t('journalKeep'), editable.log.keepLines, (value) => change('log', 'keepLines', value), '50')),
              h('div', { className: 'exp-hint', style: { margin: '10px 0 4px' } }, `${t('journalTailTitle')} · ${t('newestFirst')}`),
              h('div', { className: 'exp-journal' }, (loaded.journalTail ?? []).length === 0 ? '—' : [...loaded.journalTail].reverse().join('\n'))),
            subTab === 'accounts' ? null : h('div', { className: 'exp-settings-section' },
              h('div', { className: 'exp-subhead' },
                h('div', { className: 'exp-subtitle-sm' }, t('patchTitle')),
                h('span', { className: 'exp-hint' }, t('patchHint')),
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm',
                  onClick: () => { void generate(); },
                  disabled: state === 'patch',
                }, state === 'patch' ? t('loading') : t('patchGenerate')),
                patch === null || copied !== true ? null : h('span', { className: 'exp-badge exp-badge-ok' }, t('patchCopied'))),
              patch === null
                ? h('div', { className: 'exp-hint' }, t('patchEmpty'))
                : h('div', null,
                  h('div', { className: 'exp-hint', style: { marginBottom: 6 } },
                    patch.available === true
                      ? `${t('patchTarget')}: ${patch.target?.entryId ?? '—'} · ${t('patchCeiling')}: ${patch.ceiling}`
                      : t('patchUnavailable')),
                  h('div', { className: 'exp-hint', style: { marginBottom: 6 } }, patch.note),
                  h('div', { className: 'exp-hint', style: { marginBottom: 6 } }, t('patchScope')),
                  h('pre', { className: 'exp-pre' }, patch.diff !== '' ? patch.diff : patch.snippet),
                  h('button', {
                    type: 'button', className: 'exp-btn exp-btn-sm', style: { marginTop: 6 },
                    onClick: () => { void copy(); },
                  }, copied ? t('patchCopied') : t('patchCopy')))),
            subTab === 'accounts' ? null : h('div', { className: 'exp-settings-section' },
              h('div', { className: 'exp-subhead' },
                h('div', { className: 'exp-subtitle-sm' }, t('promptTitle')),
                h('span', { className: 'exp-hint' }, t('promptHint')),
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm',
                  onClick: generatePrompt,
                  disabled: editable === null,
                }, t('promptGenerate')),
                promptCopied ? h('span', { className: 'exp-badge exp-badge-ok' }, t('patchCopied')) : null),
              promptText === ''
                ? h('div', { className: 'exp-hint' }, t('promptEmpty'))
                : h('div', null,
                  h('pre', { className: 'exp-pre' }, promptText),
                  h('button', {
                    type: 'button', className: 'exp-btn exp-btn-sm', style: { marginTop: 6 },
                    onClick: () => { void copyPrompt(); },
                  }, promptCopied ? t('patchCopied') : t('patchCopy')))),
            subTab === 'accounts' ? null : h('div', { className: 'exp-settings-section' },
              h('div', { className: 'exp-subhead' },
                h('div', { className: 'exp-subtitle-sm' }, t('economyPromptTitle')),
                h('span', { className: 'exp-hint' }, t('economyPromptHint')),
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm',
                  onClick: () => { void copyInstruction(); },
                  disabled: loaded?.instruction === undefined,
                }, instructionCopied ? t('patchCopied') : t('patchCopy'))),
              h('pre', { className: 'exp-pre' }, loaded?.instruction ?? '')),
            subTab === 'accounts' ? null : h('div', { className: 'exp-settings-section' },
              h('div', { className: 'exp-subhead' },
                h('div', { className: 'exp-subtitle-sm' }, t('patchPromptTitle')),
                h('span', { className: 'exp-hint' }, t('patchPromptHint')),
                h('button', {
                  type: 'button', className: 'exp-btn exp-btn-sm',
                  onClick: generatePatchPrompt,
                  disabled: patch === null,
                }, t('patchPromptGenerate')),
                patchPromptCopied ? h('span', { className: 'exp-badge exp-badge-ok' }, t('patchCopied')) : null),
              patchPrompt === ''
                ? h('div', { className: 'exp-hint' }, t('patchPromptEmpty'))
                : h('div', null,
                  h('pre', { className: 'exp-pre' }, patchPrompt),
                  h('button', {
                    type: 'button', className: 'exp-btn exp-btn-sm', style: { marginTop: 6 },
                    onClick: () => { void copyPatchPrompt(); },
                  }, patchPromptCopied ? t('patchCopied') : t('patchCopy')))),
            warnings.length === 0
              ? h('div', { className: 'exp-note' }, t('noWarnings'))
              : h('div', { className: 'exp-rows' }, warnings.map((warning, index) => h('div', {
                key: `${warning.code}:${index}`,
                className: `exp-warn exp-warn-${warning.severity}`,
              }, h('span', { className: 'exp-badge' }, warning.severity >= 3 ? t('severityRisk') : warning.severity === 2 ? t('severityWarn') : t('severityInfo')),
              h('span', null, warning.text))))));
    }


    /** Sidebar icon: a trend line over a baseline, for the statistics panel. */
    function StatsIcon() {
      return h('svg', {
        viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none',
        'aria-hidden': true,
        style: { display: 'block', pointerEvents: 'none' },
      },
      h('path', {
        d: 'M4 19.5h16', stroke: 'currentColor', strokeWidth: 1.5,
        strokeLinecap: 'round', opacity: 0.5,
      }),
      h('path', {
        d: 'M5 15.5l4-4.2 3.4 2.8L18.6 7', stroke: 'currentColor', strokeWidth: 1.7,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }),
      h('circle', { cx: 5, cy: 15.5, r: 1.5, fill: 'currentColor' }),
      h('circle', { cx: 18.6, cy: 7, r: 1.5, fill: 'currentColor' }));
    }

    /** Sidebar icon: three sliders, for the settings panel. */
    function SettingsIcon() {
      return h('svg', {
        viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none',
        'aria-hidden': true,
        style: { display: 'block', pointerEvents: 'none' },
      },
      h('path', { d: 'M5 7h14', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', opacity: 0.5 }),
      h('path', { d: 'M5 12h14', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', opacity: 0.7 }),
      h('path', { d: 'M5 17h14', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', opacity: 0.5 }),
      h('circle', { cx: 9, cy: 7, r: 2.1, fill: 'var(--dsw-alias-bg-base)', stroke: 'currentColor', strokeWidth: 1.5 }),
      h('circle', { cx: 15, cy: 12, r: 2.1, fill: 'var(--dsw-alias-bg-base)', stroke: 'currentColor', strokeWidth: 1.5 }),
      h('circle', { cx: 11, cy: 17, r: 2.1, fill: 'var(--dsw-alias-bg-base)', stroke: 'currentColor', strokeWidth: 1.5 }));
    }

    /** Sidebar icon: a small bar chart drawn with `currentColor`. */
    function ExpensesIcon() {
      return h('svg', {
        viewBox: '0 0 24 24', width: 18, height: 18, fill: 'none',
        'aria-hidden': true,
        style: { display: 'block', pointerEvents: 'none' },
      },
      h('path', {
        d: 'M4 19.5h16', stroke: 'currentColor', strokeWidth: 1.5,
        strokeLinecap: 'round', opacity: 0.5,
      }),
      h('rect', { x: 5.4, y: 12.4, width: 3, height: 5, rx: 1, fill: 'currentColor', opacity: 0.5 }),
      h('rect', { x: 10.5, y: 8.6, width: 3, height: 8.8, rx: 1, fill: 'currentColor', opacity: 0.75 }),
      h('rect', { x: 15.6, y: 5, width: 3, height: 12.4, rx: 1, fill: 'currentColor' }));
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        let layout;
        const locale = ctx.get('locale');

        // Dictionaries first: the nav label and the panel copy both read them.
        if (locale !== undefined) {
          ctx.effect(() => locale.register(NS, { ru: LOCALE_RU, en: LOCALE_EN }), 'dsh-expenses: dictionaries');
        }

        const bind = locale?.bind?.(NS);
        const t = (key) => {
          const value = bind === undefined ? undefined : bind(key);
          if (typeof value === 'string' && value.length > 0 && value !== key) return value;
          return LOCALE_RU[key] ?? LOCALE_EN[key] ?? key;
        };

        ctx.effect(() => {
          const tag = document.createElement('style');
          tag.dataset.plugin = 'dsh-expenses';
          tag.textContent = CSS;
          document.head.appendChild(tag);
          return () => tag.remove();
        }, 'dsh-expenses: stylesheet');

        const disposePanel = ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, () => h(LocaleContext.Provider, { value: t }, h(ExpensesHub))));

        const disposeRow = ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          label: () => t('nav'),
          locale: NS,
        }, () => h(ExpensesIcon)));

        // The composer's usage receipt: tokens already show there, money did not.
        const disposeDock = ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'expenses-cost',
          order: 2,
          locale: NS,
        }, (props) => h(LocaleContext.Provider, { value: t },
          h(SessionCostDock, { sessionId: props?.sessionId }))));

        // The price of one exchange, right under the answer that produced it.
        const disposeTurnCost = ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
          name: 'conversation.chat.turnTail',
          id: 'expenses-turn-cost',
          order: 1,
          locale: NS,
        }, (props) => h(LocaleContext.Provider, { value: t },
          h(TurnCostChip, { turn: props?.turn, sessionId: props?.sessionId }))));

        ctx.inject(['layout'], (scoped) => {
          layout = scoped.layout;
          panelLayout = scoped.layout;
        });

        ctx.effect(() => () => {
          if (layout?.panelInfo?.getSnapshot?.().activePanelId === PANEL_ID) layout.selectPanel(null);
          if (typeof disposeRow === 'function') disposeRow();
          if (typeof disposeDock === 'function') disposeDock();
          if (typeof disposeTurnCost === 'function') disposeTurnCost();
          if (typeof disposePanel === 'function') disposePanel();
        }, 'dsh-expenses: panel teardown');
      },
    };
  },
});
