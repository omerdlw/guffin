import { parseId } from "../../lib/params";
import type { PersonDetails } from "../../lib/tmdb";
import { formatLongDate, parseDay, pluralize } from "../../lib/format";

export interface PersonFilm {
  backdropPath?: string | null;
  date: string | null;
  detail: string | null;
  id: number;
  impact: number;
  key: string;
  posterPath: string | null;
  standing: number;
  title: string;
  year: number | null;
}

export interface PersonWork extends PersonFilm {
  media: "movie" | "series";
}

export interface PersonAge {
  figure: number;
  kind: "age" | "year";
  work: PersonWork;
}

export interface PersonSeries {
  detail: string | null;
  id: number;
  impact: number;
  posterPath: string | null;
  seasons?: number | null;
  title: string;
  year: number | null;
}

export interface Decade {
  films: PersonFilm[];
  key: string;
  label: string;
}

export interface SocialLink {
  icon: string;
  key: string;
  label: string;
  url: string;
}

export interface LifeFacts {
  age: number | null;
  born: string | null;
  died: string | null;
  place: string | null;
}

const DEPARTMENT_ROLES: Readonly<Record<string, string>> = {
  Acting: "Actor",
  Directing: "Director",
  Writing: "Writer",
  Production: "Producer",
  Editing: "Editor",
  Camera: "Cinematographer",
  Sound: "Sound",
  Art: "Art",
  "Costume & Make-Up": "Costume & Make-Up",
  "Visual Effects": "Visual Effects",
  Lighting: "Lighting",
  Crew: "Crew",
};

export const parsePersonId = parseId;

export function departmentRole(department: string | null): string | null {
  if (!department) return null;
  return DEPARTMENT_ROLES[department] ?? department;
}

function lifeSpan(
  person: Pick<PersonDetails, "birthday" | "deathday">,
): string | null {
  const born = person.birthday?.slice(0, 4);
  const died = person.deathday?.slice(0, 4);
  if (born && died) return `${born}–${died}`;
  if (born) return `Born ${born}`;
  if (died) return `Died ${died}`;
  return null;
}

export function dockLine(
  person: Pick<PersonDetails, "birthday" | "deathday" | "knownForDepartment">,
  films: number,
  now: Date = new Date(),
): string {
  const age = calculateAge(person.birthday, person.deathday, now);
  return [
    departmentRole(person.knownForDepartment),
    films ? pluralize(films, "film") : null,
    age === null ? null : `${person.deathday ? "Died aged" : "Aged"} ${age}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function describePerson(
  person: PersonDetails,
  films: number | null = null,
): string {
  return [
    departmentRole(person.knownForDepartment),
    lifeSpan(person),
    films ? pluralize(films, "film") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function calculateAge(
  birthday: string | null,
  deathday: string | null,
  now: Date,
): number | null {
  const birth = parseDay(birthday);
  if (!birth) return null;
  const end = parseDay(deathday) ?? now;

  let age = end.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    end.getUTCMonth() < birth.getUTCMonth() ||
    (end.getUTCMonth() === birth.getUTCMonth() &&
      end.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age >= 0 ? age : null;
}

export function ageOn(
  day: string | null,
  { birthday, deathday }: Pick<PersonDetails, "birthday" | "deathday">,
): number | null {
  if (!day || !parseDay(day) || (deathday && day > deathday)) return null;
  return calculateAge(birthday, day, new Date(0));
}

export function getLifeFacts(
  person: Pick<PersonDetails, "birthday" | "deathday" | "placeOfBirth">,
  now: Date = new Date(),
): LifeFacts {
  return {
    age: calculateAge(person.birthday, person.deathday, now),
    born: formatLongDate(person.birthday),
    died: formatLongDate(person.deathday),
    place: person.placeOfBirth,
  };
}
