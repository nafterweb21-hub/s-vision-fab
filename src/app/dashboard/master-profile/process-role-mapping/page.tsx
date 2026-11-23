"use client";

import React, { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { SearchableSelect } from "@/components/SearchableSelect";
import { getProcessProfilesAction, getMappableDesignationsAction, updateProcessProfilesDesignationsAction } from "./actions";
import { getMainProcessesAction } from "../main-process/actions";

type Designation = { id: string; designation: string };
type ProcessProfile = {
  id: string;
  mainProcessId: string;
  routingProcess: string;
  welding: boolean;
  sprayPainting: boolean;
  machining: boolean;
  allowedDesignations: Designation[];
};

type MainProcess = {
  id: string;
  process: string;
};

export default function ProcessRoleMappingPage() {
  const [isPending, startTransition] = useTransition();
  const [processes, setProcesses] = useState<ProcessProfile[]>([]);
  const [mainProcesses, setMainProcesses] = useState<MainProcess[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [selectedMainProcessId, setSelectedMainProcessId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [subOpen, setSubOpen] = useState(false);
  const [subSearch, setSubSearch] = useState("");
  const subRef = useRef<HTMLDivElement>(null);
  const [allowedDesignationIds, setAllowedDesignationIds] = useState<string[]>([]);
  const [notification, setNotification] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const showToast = (type: "success" | "error", message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  async function loadProcesses() {
    const [resSub, resMain] = await Promise.all([
      getProcessProfilesAction(),
      getMainProcessesAction(),
    ]);
    if (resSub.success && resSub.data) {
      console.log("Sub Processes loaded:", resSub.data);
      setProcesses(resSub.data as any);
    } else {
      console.error("Failed to load sub processes:", resSub.error);
      showToast("error", "Failed to load Sub Processes: " + resSub.error);
    }
    if (resMain.success && resMain.data) setMainProcesses(resMain.data as any);
    else console.error("Failed to load main processes:", resMain.error);
  }

  useEffect(() => {
    loadProcesses();
    (async () => {
      const res = await getMappableDesignationsAction();
      if (res.success && res.data) setDesignations(res.data);
      else console.error("Failed to load designations", res.error);
    })();
  }, []);

  const filteredProcesses = useMemo(
    () => processes.filter((p) => p.mainProcessId === selectedMainProcessId),
    [processes, selectedMainProcessId],
  );

  const selectedList = useMemo(
    () => processes.filter((p) => selectedIds.includes(p.id)),
    [processes, selectedIds],
  );
  const selected = selectedList.length === 1 ? selectedList[0] : null;

  // Close the sub process dropdown on an outside click.
  useEffect(() => {
    if (!subOpen) return;
    const onDown = (e: MouseEvent) => {
      if (subRef.current && !subRef.current.contains(e.target as Node)) setSubOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [subOpen]);

  function handleSelectMainProcess(id: string) {
    setSelectedMainProcessId(id);
    setSelectedIds([]);
    setSubSearch("");
    setAllowedDesignationIds([]);
  }

  // Prefill with the designations every selected sub process already shares, so a single pick
  // shows its exact current set. Saving replaces the set on all selected sub processes.
  function commonDesignationIds(ids: string[]) {
    const procs = processes.filter((p) => ids.includes(p.id));
    if (!procs.length) return [];
    const [first, ...rest] = procs.map((p) => new Set(p.allowedDesignations.map((d) => d.id)));
    return [...first].filter((id) => rest.every((set) => set.has(id)));
  }

  function applySelection(ids: string[]) {
    setSelectedIds(ids);
    setAllowedDesignationIds(commonDesignationIds(ids));
  }

  const toggleSub = (id: string) =>
    applySelection(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);

  const visibleSubs = useMemo(
    () => filteredProcesses.filter((p) => p.routingProcess.toLowerCase().includes(subSearch.toLowerCase())),
    [filteredProcesses, subSearch],
  );
  const allVisibleSelected = visibleSubs.length > 0 && visibleSubs.every((p) => selectedIds.includes(p.id));
  const toggleAllVisible = () => {
    const vis = visibleSubs.map((p) => p.id);
    applySelection(
      allVisibleSelected
        ? selectedIds.filter((id) => !vis.includes(id))
        : [...new Set([...selectedIds, ...vis])],
    );
  };

  const toggleDesignation = (rid: string) =>
    setAllowedDesignationIds((prev) =>
      prev.includes(rid) ? prev.filter((r) => r !== rid) : [...prev, rid],
    );

  function handleSave() {
    if (!selectedList.length) return;
    startTransition(async () => {
      const res = await updateProcessProfilesDesignationsAction(selectedIds, {
        allowedDesignationIds,
      });
      if (res.success) {
        showToast(
          "success",
          selectedList.length === 1
            ? `Designations updated for "${selectedList[0].routingProcess}".`
            : `Designations updated for ${selectedList.length} sub processes.`,
        );
        await loadProcesses();
      } else {
        showToast("error", res.error || "Failed to update designations.");
      }
    });
  }

  // Dirty when any selected sub process's current set differs from the chosen one.
  const dirty = useMemo(() => {
    if (!selectedList.length) return false;
    return selectedList.some((p) => {
      const current = new Set((p.allowedDesignations ?? []).map((r) => r.id));
      if (current.size !== allowedDesignationIds.length) return true;
      return allowedDesignationIds.some((id) => !current.has(id));
    });
  }, [selectedList, allowedDesignationIds]);

  return (
    <div className="flex-1 py-3 w-full space-y-4">
      {notification && (
        <div
          className={`fixed top-6 left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl border text-sm font-semibold ${
            notification.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {notification.message}
        </div>
      )}

      <div className="flex items-center gap-4">
        <Link
          href="/dashboard/master-profile/main-process"
          className="p-2 rounded-lg hover:bg-blue-50 text-blue-500 transition-colors"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-blue-900">Process Designation Mapping</h1>
          <p className="text-sm text-blue-500">
            Select a main process, then a sub process (routing process) to choose which designations may run it in the production terminal.
          </p>
        </div>
      </div>
      <div className="bg-slate-100 p-4 text-xs font-mono overflow-auto max-h-48 rounded hidden">
        <div>selectedMainProcessId: {selectedMainProcessId}</div>
        <div>processes count: {processes.length}</div>
        <div>filtered count: {filteredProcesses.length}</div>
        <div>processes: {JSON.stringify(processes, null, 2)}</div>
      </div>

      <div className="bg-white rounded-2xl border border-blue-200 shadow-sm p-6 space-y-6">
        <div className="space-y-1 max-w-md">
          <label className="text-xs font-bold text-blue-900 uppercase tracking-wider">
            Main Process <span className="text-rose-500">*</span>
          </label>
          <SearchableSelect
            value={selectedMainProcessId}
            onChange={(e) => handleSelectMainProcess(e.target.value)}
            className="w-full rounded-lg border border-blue-200 px-4 py-2.5 text-sm text-blue-900 outline-none focus:ring-2 focus:ring-cyan-500 transition-all bg-white"
          >
            <option value="">-- Select a Main Process --</option>
            {mainProcesses.map((mp) => (
              <option key={mp.id} value={mp.id}>
                {mp.process}
              </option>
            ))}
          </SearchableSelect>
        </div>

        {selectedMainProcessId && (
          <div className="space-y-1 max-w-md pt-2 border-t border-blue-100">
            <label className="text-xs font-bold text-blue-900 uppercase tracking-wider">
              Sub Process <span className="text-rose-500">*</span>
            </label>
            <div className="relative" ref={subRef}>
              <button
                type="button"
                onClick={() => setSubOpen((o) => !o)}
                className="w-full flex items-center justify-between gap-2 rounded-lg border border-blue-200 px-4 py-2.5 text-sm text-left text-blue-900 outline-none focus:ring-2 focus:ring-cyan-500 transition-all bg-white"
              >
                <span className={`truncate ${selectedList.length ? "" : "text-blue-400"}`}>
                  {selectedList.length === 0
                    ? "-- Select Sub Processes --"
                    : selectedList.length <= 2
                      ? selectedList.map((p) => p.routingProcess).join(", ")
                      : `${selectedList.length} sub processes selected`}
                </span>
                <svg className={`h-4 w-4 shrink-0 text-blue-500 transition-transform ${subOpen ? "rotate-180" : ""}`} viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
                </svg>
              </button>
              {subOpen && (
                <div className="absolute z-50 mt-1 w-full rounded-lg border border-blue-200 bg-white shadow-lg">
                  <div className="p-2 border-b border-blue-100">
                    <input
                      type="text"
                      autoFocus
                      value={subSearch}
                      onChange={(e) => setSubSearch(e.target.value)}
                      placeholder="Search sub processes..."
                      className="w-full rounded-md border border-blue-200 px-3 py-1.5 text-sm text-blue-900 outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                  </div>
                  {visibleSubs.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-blue-400">No sub processes found.</p>
                  ) : (
                    <ul className="max-h-64 overflow-auto py-1">
                      <li>
                        <label className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-blue-900 hover:bg-blue-50 cursor-pointer border-b border-blue-50">
                          <input
                            type="checkbox"
                            checked={allVisibleSelected}
                            onChange={toggleAllVisible}
                            className="h-4 w-4 rounded border-blue-300 text-cyan-600 focus:ring-cyan-500"
                          />
                          Select all
                        </label>
                      </li>
                      {visibleSubs.map((p) => (
                        <li key={p.id}>
                          <label className="flex items-center gap-2 px-4 py-2 text-sm text-blue-900 hover:bg-blue-50 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(p.id)}
                              onChange={() => toggleSub(p.id)}
                              className="h-4 w-4 rounded border-blue-300 text-cyan-600 focus:ring-cyan-500"
                            />
                            <span className="flex-1">{p.routingProcess}</span>
                            {p.allowedDesignations.length > 0 && (
                              <span className="text-[10px] text-blue-400">
                                {p.allowedDesignations.length} designation{p.allowedDesignations.length > 1 ? "s" : ""}
                              </span>
                            )}
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {selectedList.length > 0 ? (
          <div className="space-y-4 pt-4 border-t border-blue-100">
            {selected ? (
            <div className="space-y-2">
              <label className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                Process Types
              </label>
              <div className="flex gap-2">
                <span className={`px-2.5 py-1 text-xs font-semibold rounded-md border ${selected.welding ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-50 text-slate-400 border-slate-200'}`}>Welding: {selected.welding ? "Yes" : "No"}</span>
                <span className={`px-2.5 py-1 text-xs font-semibold rounded-md border ${selected.sprayPainting ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-50 text-slate-400 border-slate-200'}`}>Spray Painting: {selected.sprayPainting ? "Yes" : "No"}</span>
                <span className={`px-2.5 py-1 text-xs font-semibold rounded-md border ${selected.machining ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-50 text-slate-400 border-slate-200'}`}>Machining: {selected.machining ? "Yes" : "No"}</span>
              </div>
            </div>
            ) : (
            <div className="space-y-2">
              <label className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                Selected Sub Processes ({selectedList.length})
              </label>
              <ul className="divide-y divide-blue-50 rounded-lg border border-blue-100 text-xs">
                {selectedList.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="font-bold text-blue-900">{p.routingProcess}</span>
                    <span className="text-blue-500">
                      Current: {p.allowedDesignations.length ? p.allowedDesignations.map((d) => d.designation).join(", ") : "Everyone"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            )}

            <div className="space-y-2 pt-2 border-t border-blue-50">
              <label className="text-xs font-bold text-blue-900 uppercase tracking-wider">
                Allowed Designations
              </label>
              <p className="text-[10px] text-blue-400">
                Only employees with a selected designation may run this process. Leave all unchecked to allow everyone.
                {selectedList.length > 1 && " Saving replaces the designations of all selected sub processes with this set (pre-checked: designations they all share)."}
              </p>
              {designations.length === 0 ? (
                <p className="text-xs text-blue-400">No active designations found.</p>
              ) : (
                <div className="flex flex-wrap gap-2 pt-1">
                  {designations.map((r) => {
                    const checked = allowedDesignationIds.includes(r.id);
                    return (
                      <button
                        type="button"
                        key={r.id}
                        onClick={() => toggleDesignation(r.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                          checked
                            ? "bg-cyan-600 text-white border-cyan-600"
                            : "bg-white text-blue-700 border-blue-200 hover:bg-blue-50"
                        }`}
                      >
                        {r.designation}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex justify-end pt-4">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isPending || !dirty}
                  className="px-6 py-2.5 text-sm font-bold text-white bg-cyan-600 hover:bg-cyan-500 rounded-lg shadow-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isPending ? "Saving..." : "Save Designations"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-blue-400 border-t border-blue-100 pt-6">
            Select one or more sub processes above to assign their designations.
          </p>
        )}
      </div>
    </div>
  );
}

