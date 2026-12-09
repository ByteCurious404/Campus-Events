type DraftEventViewer = {
  id: string;
  roles: readonly string[];
};

export function canViewDraftEvent(
  user: DraftEventViewer | null,
  organizerId: string,
): boolean {
  return Boolean(
    user &&
      (user.roles.includes("Administrator") ||
        (user.roles.includes("Organizer") && user.id === organizerId)),
  );
}
