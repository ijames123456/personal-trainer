import {
  MAX_BODY_FAT_PERCENT,
  MAX_WEIGHT_KG,
  MIN_BODY_FAT_PERCENT,
  MIN_WEIGHT_KG,
} from "../energy/constants";
import type { NumberKey } from "./types";

export type ColumnSpec =
  | { key: "measuredAt"; header: string; required: boolean }
  | { key: NumberKey; header: string; required: boolean; min: number; max: number };

// Header text copied from line 1 of an export of one InBody model; other models
// may differ. The file has more columns: lesson 10 adds them here.
// Ranges without a constant are wide typo catchers, a design choice.
export const COLUMNS: readonly ColumnSpec[] = [
  { key: "measuredAt", header: "วันที่", required: true },
  { key: "weightKg", header: "น้ำหนัก(kg)", required: true, min: MIN_WEIGHT_KG, max: MAX_WEIGHT_KG },
  { key: "bmi", header: "BMI(kg/m²)", required: false, min: 10, max: 100 },
  {
    key: "bodyFatPercent",
    header: "สัดส่วนไขมันในร่างกาย(%)",
    required: false,
    min: MIN_BODY_FAT_PERCENT,
    max: MAX_BODY_FAT_PERCENT,
  },
  { key: "fatMassKg", header: "มวลไขมันในร่างกาย(kg)", required: false, min: 0, max: 200 },
  { key: "bmrKcal", header: "อัตราการเผาผลาญพื้นฐาน(kcal)", required: false, min: 500, max: 5000 },
];
