export type Strength = { level: 0 | 1 | 2 | 3; label: string };

/** Rough length/character-class hint. Not an entropy estimate: just nudges toward longer. */
export function passwordStrength(password: string): Strength {
  const length = [...password].length;
  if (length === 0) return { level: 0, label: '' };
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) =>
    re.test(password),
  ).length;
  if (length < 8) return { level: 0, label: 'Too short — use at least 8 characters' };
  if (length >= 16 || (length >= 12 && classes >= 3)) return { level: 3, label: 'Strong' };
  if (length >= 10 && classes >= 2) return { level: 2, label: 'OK — longer is safer' };
  return { level: 1, label: 'Weak — make it longer or mix in numbers and symbols' };
}
