import type { ActivityLevel, Sex } from "./types";

// Every number here must equal its twin in api/internal/energy/energy.go; the
// shared vectors in testdata/energy/ catch a difference.
// "Unverified" means nobody has checked it against the original source yet.

// Input bounds, inclusive. Weight, height and age copy internal/profile.
export const MIN_WEIGHT_KG = 30;
export const MAX_WEIGHT_KG = 300;
export const MIN_HEIGHT_CM = 120;
export const MAX_HEIGHT_CM = 230;
export const MIN_AGE_YEARS = 18;
export const MAX_AGE_YEARS = 100;
// Wide enough for any adult; it mainly catches typos. A design choice, unverified.
export const MIN_BODY_FAT_PERCENT = 3;
export const MAX_BODY_FAT_PERCENT = 60;

// Mifflin-St Jeor sex offsets (unverified). "unspecified" is the midpoint of the
// other two: our own choice, not science.
export const MIFFLIN_SEX_OFFSET: Readonly<Record<Sex, number>> = { male: 5, female: -161, unspecified: -78 };

// Usual TDEE multipliers (unverified).
export const ACTIVITY_MULTIPLIERS: Readonly<Record<ActivityLevel, number>> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};
// Half of the 0.175 gap between two levels: people often pick the neighbouring
// level. A design choice.
export const MULTIPLIER_HALF_GAP = 0.0875;
// BMR formulas are about +-10% for most people (unverified). Written as two
// literals so JS and Go multiply by exactly the same doubles.
export const BMR_LOW_FACTOR = 0.9;
export const BMR_HIGH_FACTOR = 1.1;

// Gain surplus in kcal per day (unverified).
export const GAIN_LOW_KCAL = 200;
export const GAIN_POINT_KCAL = 275;
export const GAIN_HIGH_KCAL = 350;

// Loss deficit: a share of TDEE, kept inside fixed limits (unverified).
export const LOSS_FRACTION = 0.15;
export const MIN_DEFICIT_KCAL = 300;
export const MAX_DEFICIT_KCAL = 750;
// WHO underweight cut-off (citation not checked): no deficit below it.
export const MIN_BMI_FOR_LOSS = 18.5;
// A rule of thumb, not a medical standard. 1350 for "unspecified" is the midpoint.
export const SEX_FLOOR_KCAL: Readonly<Record<Sex, number>> = { male: 1500, female: 1200, unspecified: 1350 };
// The classic 7700 kcal per kg of body weight; it overstates long-term loss.
export const KCAL_PER_KG = 7700;
export const MAX_WEEKLY_LOSS_FRACTION = 0.01;

// Protein in grams per kg of body weight (unverified).
export const PROTEIN_LOW_G_PER_KG = 1.6;
export const PROTEIN_DEFAULT_G_PER_KG = 1.8;
export const PROTEIN_LOSS_G_PER_KG = 2.0;
export const PROTEIN_HIGH_G_PER_KG = 2.2;
// From this BMI, protein per kg of total weight probably overshoots.
export const HIGH_BMI_FOR_PROTEIN = 30;

// Katch-McArdle (unverified).
export const KATCH_BASE_KCAL = 370;
export const KATCH_KCAL_PER_LEAN_KG = 21.6;
// Largest accepted gap between two ways of getting lean mass (ROADMAP section 4).
export const LEAN_MASS_TOLERANCE_KG = 0.5;
