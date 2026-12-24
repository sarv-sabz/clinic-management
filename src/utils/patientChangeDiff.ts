import { toFarsiDigits } from './persianUtils';

export interface PatientChangeItem {
  key: string;
  label: string;
  category: 'file_number' | 'personal' | 'medical';
  oldValue: string;
  newValue: string;
  type: 'added' | 'changed' | 'removed';
}

export interface PatientDraftState {
  name: string;
  mobile: string;
  nationalId?: string;
  birthDate?: string;
  gender?: string;
  dentalFile?: string;
  aestheticFile?: string;
  laserFile?: string;
  medicalNotes?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  emergencyRelation?: string;
}

export interface PatientCurrentState {
  name: string;
  mobile: string;
  nationalId?: string | null;
  birthDate?: string | null;
  gender?: string | null;
  dentalFile?: string | null;
  aestheticFile?: string | null;
  laserFile?: string | null;
  medicalNotes?: string | null;
  emergencyName?: string | null;
  emergencyPhone?: string | null;
  emergencyRelation?: string | null;
}

const genderLabels: Record<string, string> = {
  male: 'آقا',
  female: 'خانم',
  '': 'نامشخص'
};

export function computePatientChanges(
  current: PatientCurrentState,
  draft: PatientDraftState
): PatientChangeItem[] {
  const changes: PatientChangeItem[] = [];

  // Helper for physical file numbers
  const checkFileNumber = (
    key: string,
    label: string,
    currVal: string | null | undefined,
    draftVal: string | null | undefined
  ) => {
    const oldV = (currVal || '').trim();
    const newV = (draftVal || '').trim();
    if (oldV !== newV) {
      if (!oldV && newV) {
        changes.push({
          key,
          label,
          category: 'file_number',
          oldValue: 'ندارد',
          newValue: toFarsiDigits(newV),
          type: 'added'
        });
      } else if (oldV && !newV) {
        changes.push({
          key,
          label,
          category: 'file_number',
          oldValue: toFarsiDigits(oldV),
          newValue: 'حذف شماره (آزادسازی)',
          type: 'removed'
        });
      } else if (oldV && newV) {
        changes.push({
          key,
          label,
          category: 'file_number',
          oldValue: toFarsiDigits(oldV),
          newValue: toFarsiDigits(newV),
          type: 'changed'
        });
      }
    }
  };

  // Check physical file numbers first
  checkFileNumber('dentalFile', 'شماره پرونده دندانپزشکی', current.dentalFile, draft.dentalFile);
  checkFileNumber('aestheticFile', 'شماره پرونده زیبایی', current.aestheticFile, draft.aestheticFile);
  checkFileNumber('laserFile', 'شماره پرونده لیزر', current.laserFile, draft.laserFile);

  // Helper for text fields
  const checkText = (
    key: string,
    label: string,
    category: 'personal' | 'medical',
    currVal: string | null | undefined,
    draftVal: string | null | undefined,
    isDigit: boolean = false
  ) => {
    const oldV = (currVal || '').trim();
    const newV = (draftVal || '').trim();
    if (oldV !== newV) {
      if (!oldV && newV) {
        changes.push({
          key,
          label,
          category,
          oldValue: 'ثبت نشده',
          newValue: isDigit ? toFarsiDigits(newV) : newV,
          type: 'added'
        });
      } else if (oldV && !newV) {
        changes.push({
          key,
          label,
          category,
          oldValue: isDigit ? toFarsiDigits(oldV) : oldV,
          newValue: 'پاک شده',
          type: 'removed'
        });
      } else if (oldV && newV) {
        changes.push({
          key,
          label,
          category,
          oldValue: isDigit ? toFarsiDigits(oldV) : oldV,
          newValue: isDigit ? toFarsiDigits(newV) : newV,
          type: 'changed'
        });
      }
    }
  };

  checkText('name', 'نام و نام خانوادگی', 'personal', current.name, draft.name);
  checkText('mobile', 'شماره همراه', 'personal', current.mobile, draft.mobile, true);
  checkText('nationalId', 'کد ملی', 'personal', current.nationalId, draft.nationalId, true);
  checkText('birthDate', 'تاریخ تولد', 'personal', current.birthDate, draft.birthDate, true);

  // Gender
  const oldGender = (current.gender || '').trim();
  const newGender = (draft.gender || '').trim();
  if (oldGender !== newGender) {
    changes.push({
      key: 'gender',
      label: 'جنسیت',
      category: 'personal',
      oldValue: genderLabels[oldGender] || 'نامشخص',
      newValue: genderLabels[newGender] || 'نامشخص',
      type: 'changed'
    });
  }

  // Medical notes
  checkText('medicalNotes', 'هشدارهای پزشکی و بالینی', 'medical', current.medicalNotes, draft.medicalNotes);

  // Emergency contact
  checkText('emergencyName', 'نام مخاطب اضطراری', 'personal', current.emergencyName, draft.emergencyName);
  checkText('emergencyPhone', 'شماره تماس اضطراری', 'personal', current.emergencyPhone, draft.emergencyPhone, true);
  checkText('emergencyRelation', 'نسبت مخاطب اضطراری', 'personal', current.emergencyRelation, draft.emergencyRelation);

  return changes;
}
