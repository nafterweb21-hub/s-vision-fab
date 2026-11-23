// Shapes the pending parameter records into display rows for the confirmation list.
// Dates stay ISO strings; the client formats them in the viewer's timezone.

export type ParamType = "Welding" | "SprayPainting" | "Machining";

export type ParamField = {
  label: string;
  value: string | null;
  /** "dt" = date + time, "d" = date only. */
  fmt?: "dt" | "d";
  wide?: boolean;
};

export type ParamSection = { title: string; fields: ParamField[] };

export type ParamRow = {
  id: string;
  type: ParamType;
  workOrderNo: string;
  customerPoRef: string | null;
  customerName: string;
  jobDescription: string;
  woQty: number | null;
  completedQty: number | null;
  uom: string;
  operator: string;
  timeIn: string | null;
  timeOut: string | null;
  /** Up to four headline parameters shown in the list row. */
  summary: { label: string; value: string }[];
  sections: ParamSection[];
  /** Machining only. */
  toolList?: string[];
};

const str = (v: unknown): string | null => {
  if (v === null || v === undefined || v === "") return null;
  return String(v);
};

const withUnit = (v: unknown, unit: string) => (str(v) ? `${str(v)} ${unit}` : null);

/* eslint-disable @typescript-eslint/no-explicit-any -- Prisma payloads with deep includes */
function base(p: any, type: ParamType): Omit<ParamRow, "summary" | "sections" | "toolList"> {
  const ts = p.timesheet ?? {};
  const wo = ts.routingProcess?.inProcess?.workOrder ?? {};
  return {
    id: p.id,
    type,
    workOrderNo: wo.workOrderNo ?? "—",
    customerPoRef: str(wo.customerPoRef),
    customerName: wo.customer?.customerName ?? "—",
    jobDescription: wo.jobDescription ?? "—",
    woQty: wo.quantity != null ? Number(wo.quantity) : null,
    completedQty: ts.completedQty != null ? Number(ts.completedQty) : null,
    uom: wo.uom ?? "",
    operator: ts.employee?.name ?? "—",
    timeIn: ts.timeIn ? new Date(ts.timeIn).toISOString() : null,
    timeOut: ts.timeOut ? new Date(ts.timeOut).toISOString() : null,
  };
}

const compact = (items: { label: string; value: string | null }[]) =>
  items.filter((i): i is { label: string; value: string } => !!i.value).slice(0, 4);

export function weldingRow(p: any): ParamRow {
  const m = p.weldingMachine ?? {};
  const materials = (p.materialTypes ?? []).map((t: any) => t.type).join(", ");
  const weldTypes = (p.weldingTypes ?? []).map((t: any) => t.type).join(", ");
  return {
    ...base(p, "Welding"),
    summary: compact([
      { label: "Joint", value: str(p.typeOfJoint?.joint) },
      { label: "Electrode", value: str(p.electrodeType) },
      { label: "Position", value: str(p.weldingPosition) },
      { label: "V / A", value: p.voltageVolts != null || p.currentAmp != null ? `${p.voltageVolts ?? "—"} V · ${p.currentAmp ?? "—"} A` : null },
    ]),
    sections: [
      {
        title: "Material & machine",
        fields: [
          { label: "Type of Material", value: str(materials) },
          { label: "Type of Welding", value: str(weldTypes) },
          { label: "Welding Machine", value: str(m.machineCode) },
          { label: "Machine No", value: str(m.machineNo) },
          { label: "Brand", value: str(m.brand) },
          { label: "Model", value: str(m.model) },
          { label: "Current", value: str(m.current) },
          { label: "S/No", value: str(m.serialNo) },
        ],
      },
      {
        title: "Welding parameters",
        fields: [
          { label: "Type of Joint", value: str(p.typeOfJoint?.joint) },
          { label: "Electrode Type", value: str(p.electrodeType) },
          { label: "Welding Position", value: str(p.weldingPosition) },
          { label: "Welding Joint", value: str(p.weldingJoint) },
          { label: "Welding Size", value: withUnit(p.weldingSizeMm, "mm") },
          { label: "Voltage", value: withUnit(p.voltageVolts, "V") },
          { label: "Current", value: withUnit(p.currentAmp, "A") },
          { label: "Cooling Time", value: withUnit(p.coolingTimeMins, "min") },
          { label: "Pre Heating", value: withUnit(p.preHeatingC, "°C") },
          { label: "Post Heating", value: withUnit(p.postHeatingC, "°C") },
          { label: "Heat Treatment", value: withUnit(p.heatTreatmentHrc, "HRC") },
          { label: "Remark", value: str(p.remark), wide: true },
        ],
      },
    ],
  };
}

export function sprayRow(p: any): ParamRow {
  const block = (prefix: string, suffix = "") => [
    { label: `Start${suffix ? " 2" : ""}`, value: str(p[`${prefix}StartDatetime${suffix}`]), fmt: "dt" as const },
    { label: `End${suffix ? " 2" : ""}`, value: str(p[`${prefix}EndDatetime${suffix}`]), fmt: "dt" as const },
    { label: `Weather${suffix ? " 2" : ""}`, value: str(p[`${prefix}GeneralWeather${suffix}`]) },
    { label: `Env. Temperature${suffix ? " 2" : ""}`, value: str(p[`${prefix}EnvTemperature${suffix}`]) },
    { label: `Rel. Humidity${suffix ? " 2" : ""}`, value: str(p[`${prefix}RelativeHumidity${suffix}`]) },
  ];
  return {
    ...base(p, "SprayPainting"),
    summary: compact([
      { label: "Paint", value: str(p.typeOfPaint) },
      { label: "Tank", value: withUnit(p.paintTankPressurePsi, "psi") },
      { label: "Nozzle", value: str(p.sprayNozzleSize) ? `Ø ${p.sprayNozzleSize}` : null },
      { label: "Top DFT", value: str(p.topcoatDftMeasurement) },
    ]),
    sections: [
      {
        title: "General",
        fields: [
          { label: "Paint Tank Pressure", value: withUnit(p.paintTankPressurePsi, "psi") },
          { label: "Spray Nozzle Size", value: str(p.sprayNozzleSize) ? `Ø ${p.sprayNozzleSize}` : null },
          { label: "Type of Paint", value: str(p.typeOfPaint) },
          { label: "Remark", value: str(p.remark), wide: true },
        ],
      },
      {
        title: "A. Surface preparation",
        fields: [
          ...block("surface"),
          { label: "Abrasive Type", value: str(p.surfaceAbrasiveType) },
          { label: "Sandpaper Grit", value: str(p.surfaceSandpaperGrit) },
        ],
      },
      {
        title: "B. Primer coat",
        fields: [
          ...block("primer"),
          { label: "Paint Batch No", value: str(p.primerPaintBatchNo) },
          { label: "Expiry Date", value: str(p.primerExpiryDate), fmt: "d" },
          { label: "DFT Result", value: str(p.primerDftMeasurement) },
        ],
      },
      {
        title: "C. Top coat",
        fields: [
          ...block("topcoat"),
          { label: "Abrasive Type", value: str(p.topcoatAbrasiveType) },
          { label: "Sandpaper Grit", value: str(p.topcoatSandpaperGrit) },
          ...block("topcoat", "2"),
          { label: "Paint Batch No", value: str(p.topcoatPaintBatchNo) },
          { label: "Expiry Date", value: str(p.topcoatExpiryDate), fmt: "d" },
          { label: "DFT Result", value: str(p.topcoatDftMeasurement) },
          { label: "Adhesive Test", value: str(p.topcoatAdhesiveTestResult) },
          { label: "Additional Remark", value: str(p.additionalRemark), wide: true },
        ],
      },
    ],
  };
}

export function machiningRow(p: any): ParamRow {
  const m = p.machine ?? {};
  const tools: string[] = (p.toolLists ?? []).map((t: any) => str(t.toolValue) ?? "—");
  const hr = str(p.partRuntimeHr);
  const mins = str(p.partRuntimeMins);
  return {
    ...base(p, "Machining"),
    summary: compact([
      { label: "Machine", value: str(m.machineNo) },
      { label: "CNC", value: str(p.cncProgramNo) },
      { label: "Runtime", value: hr || mins ? `${hr ?? 0} h ${mins ?? 0} m` : null },
      { label: "Tools", value: tools.length ? String(tools.length) : null },
    ]),
    sections: [
      {
        title: "Machine",
        fields: [
          { label: "Machine Type", value: str(m.machineType) },
          { label: "Machine Serial No", value: str(m.serialNo) },
          { label: "Machine No / Name", value: str(m.machineNo) },
          { label: "Brand", value: str(m.brand) },
          { label: "Model", value: str(m.model) },
          { label: "Operation Type", value: str(m.operationType) },
        ],
      },
      {
        title: "Machining parameters",
        fields: [
          { label: "CNC Program No", value: str(p.cncProgramNo) },
          { label: "Test Run", value: str(p.testRun) },
          { label: "Special Tooling", value: str(p.specialTooling) },
          { label: "Part Runtime (Hr)", value: hr },
          { label: "Part Runtime (Mins)", value: mins },
          { label: "Remark", value: str(p.remark), wide: true },
        ],
      },
    ],
    toolList: tools,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
