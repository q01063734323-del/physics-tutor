// Keep the existing Studio role and the legacy invitation operator separate.
export const studioTeacherEmail = "e.galkin07@mail.ru";
export function canManageStudents(email: string | undefined) {
  return email === studioTeacherEmail || email === "e.galkin58@mail.ru";
}
