/** ANSM BDPM flat-file names (UTF-8 tab-separated). */

export const BDPM_FILE_CIS_CIP = "CIS_CIP_bdpm.txt";
export const BDPM_FILE_CIS_COMPO = "CIS_COMPO_bdpm.txt";
export const BDPM_FILE_CIS_ATC = "CIS_ATC_bdpm.txt";
export const BDPM_FILE_CIS = "CIS_bdpm.txt";

export const BDPM_REQUIRED_MINIMAL = [BDPM_FILE_CIS_CIP] as const;

export const BDPM_OPTIONAL_MINIMAL = [
  BDPM_FILE_CIS_COMPO,
  BDPM_FILE_CIS_ATC,
  BDPM_FILE_CIS,
] as const;
