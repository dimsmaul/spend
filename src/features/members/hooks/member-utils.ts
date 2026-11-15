export const getInitials = (name: string, email: string): string => {
  const clean = (name || email || "U").trim();
  const parts = clean.split(" ");
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
};
