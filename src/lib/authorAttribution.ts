import { Author, Profile } from '../types';

export interface AuthorUserIdentity {
  id?: string | null;
  email?: string | null;
  fullName?: string | null;
}

const EDITORIAL_DESK_SLUGS = new Set([
  'editorial-desk',
  'amaan-estate-editorial-desk',
  'amaanestate-editorial-desk',
]);

export function profileToAuthorIdentity(
  profile?: Pick<Profile, 'id' | 'email' | 'full_name'> | null
): AuthorUserIdentity | null {
  if (!profile) return null;
  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
  };
}

export function isEditorialDeskAuthor(
  author?: Pick<Author, 'name' | 'slug'> | null
): boolean {
  if (!author) return false;
  const slug = (author.slug || '').trim().toLowerCase();
  const name = (author.name || '').trim().toLowerCase();
  return EDITORIAL_DESK_SLUGS.has(slug) || name.includes('editorial desk');
}

export function findMappedAuthorForUser(
  authors: Author[],
  user?: AuthorUserIdentity | null
): Author | null {
  if (!user || authors.length === 0) return null;

  const prioritized = [
    ...authors.filter((a) => a.active !== false),
    ...authors.filter((a) => a.active === false),
  ];

  if (user.id) {
    const byProfile = prioritized.find((a) => a.profile_id && a.profile_id === user.id);
    if (byProfile) return byProfile;
  }

  const normalizedEmail = (user.email || '').trim().toLowerCase();
  if (normalizedEmail) {
    const byEmail = prioritized.find(
      (a) => (a.email || '').trim().toLowerCase() === normalizedEmail
    );
    if (byEmail) return byEmail;
  }

  const normalizedName = (user.fullName || '').trim().toLowerCase();
  if (normalizedName) {
    const byName = prioritized.find(
      (a) => (a.name || '').trim().toLowerCase() === normalizedName
    );
    if (byName) return byName;
  }

  return null;
}

export function findEditorialDeskAuthor(authors: Author[]): Author | null {
  if (authors.length === 0) return null;
  const activeMatch = authors.find(
    (a) => a.active !== false && isEditorialDeskAuthor(a)
  );
  if (activeMatch) return activeMatch;
  return authors.find((a) => isEditorialDeskAuthor(a)) || null;
}

export function resolveValidAuthor(options: {
  requestedAuthorId?: string | null;
  authors: Author[];
  user?: AuthorUserIdentity | null;
}): Author | null {
  const { requestedAuthorId, authors, user } = options;
  if (!authors || authors.length === 0) return null;

  const trimmedRequested = (requestedAuthorId || '').trim();
  if (trimmedRequested) {
    const explicit = authors.find((a) => a.id === trimmedRequested);
    if (explicit) return explicit;
  }

  const mappedUserAuthor = findMappedAuthorForUser(authors, user);
  if (mappedUserAuthor) return mappedUserAuthor;

  const editorialDesk = findEditorialDeskAuthor(authors);
  if (editorialDesk) return editorialDesk;

  return authors.find((a) => a.active !== false) || authors[0] || null;
}
