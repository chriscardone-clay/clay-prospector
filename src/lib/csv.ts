import Papa from "papaparse";

export type FlatRecord = Record<string, string | number | boolean | null>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function flattenRecord(
  record: Record<string, unknown>,
  prefix = "",
  output: FlatRecord = {},
): FlatRecord {
  for (const [key, value] of Object.entries(record)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value)) {
      flattenRecord(value, path, output);
    } else if (Array.isArray(value)) {
      output[path] = JSON.stringify(value);
    } else if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      output[path] = value;
    } else if (value !== undefined) {
      output[path] = String(value);
    }
  }
  return output;
}

export function recordsToCsv(records: Record<string, unknown>[]): string {
  return Papa.unparse(records.map((record) => flattenRecord(record)), {
    escapeFormulae: true,
    newline: "\r\n",
  });
}

export function valueAtPath(record: unknown, path: string): unknown {
  if (!path) return record;
  return path.split(".").reduce<unknown>((value, segment) => {
    if (!isPlainObject(value)) return undefined;
    return value[segment];
  }, record);
}

export function mapRoutineInputs(
  record: Record<string, unknown>,
  mapping: Record<string, string>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(mapping).map(([inputName, sourcePath]) => [
      inputName,
      valueAtPath(record, sourcePath),
    ]),
  );
}

export function appendRoutineOutput(
  record: Record<string, unknown>,
  result: Record<string, unknown>,
  mapping: Record<string, string>,
): Record<string, unknown> {
  const additions = Object.fromEntries(
    Object.entries(mapping).map(([columnName, resultPath]) => [
      columnName,
      valueAtPath(result, resultPath),
    ]),
  );
  return { ...record, ...additions };
}
