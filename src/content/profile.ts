/**
 * Everything personal on the site comes from here, and everything here comes
 * from the CV (see PROFILE_INVENTORY.md). Nothing is embellished.
 */

/**
 * Grade averages are in the CV; shown since the owner approved it (25.11.2026).
 * `false` takes them out of the fact strip and the education entries again.
 */
export const SHOW_GRADES = true;

/**
 * The CV download at `PROFILE.cvFile`: the owner's CV without the phone number
 * and with the site's portrait (approved 25.11.2026, see OPEN_QUESTIONS.md).
 * `false` turns the button back into "Request CV" (email).
 */
export const CV_PUBLISHED = true;

export const PROFILE = {
  name: "Paul Pignitter",
  fullName: "Paul Ilja Pignitter",
  monogram: "PP",
  role: "Software Engineering student",
  university: "TU Graz",
  location: "Graz, Austria",
  email: "paul@paulpignitter.com",
  cvFile: "/cv/Paul_Pignitter_CV.pdf",
  links: {
    github: "https://github.com/Queezo1",
    linkedin: "https://www.linkedin.com/in/paul-pignitter-9762b636b/",
    tiktok: "https://www.tiktok.com/@paulpignitter",
  },
} as const;

export interface Fact {
  value: string;
  label: string;
  /** Needs the owner's approval before it is shown (see SHOW_GRADES). */
  gated?: boolean;
}

const ALL_FACTS: Fact[] = [
  { value: "Semester 3", label: "BSc Software Engineering and Management, TU Graz" },
  { value: "On track", label: "for the standard study duration" },
  { value: "1.6", label: "grade average at TU Graz (Austrian scale, 1 = best)", gated: true },
  { value: "1.0", label: "Matura grade average, IT focus (1 = best)", gated: true },
  { value: "C, C++", label: "advanced, my strongest languages" },
  { value: "Aug 2027", label: "looking for an internship in Graz" },
];

export const FACTS: Fact[] = ALL_FACTS.filter((f) => SHOW_GRADES || !f.gated);

export interface TimelineStep {
  when: string;
  title: string;
  text: string;
}

/** The learning path the home page line writes. Oldest first. */
export const TIMELINE: TimelineStep[] = [
  {
    when: "2024",
    title: "Matura, BRG Keplerstraße",
    text: SHOW_GRADES
      ? "Secondary school in Graz with an IT focus. Grade average 1.0 (Austrian scale, 1 = best)."
      : "Secondary school in Graz with an IT focus.",
  },
  {
    when: "Oct 2024 – Jun 2025",
    title: "Civil service, ABZ Andritz",
    text: "Kitchen team: teamwork under time pressure and daily work with people with disabilities.",
  },
  {
    when: "Oct 2025",
    title: "TU Graz, Software Engineering and Management",
    text: "First two semesters completed in full, including Introduction to Structured Programming, Object-Oriented Programming 1, Data Structures and Algorithms, and Discrete Mathematics.",
  },
  {
    when: "Now",
    title: "Semester 3",
    text: "Currently taking OOP 2, System Level Programming, Algorithms and Games, and Artificial Intelligence 1.",
  },
];

export interface Entry {
  when: string;
  title: string;
  place?: string;
  text: string;
}

export const EDUCATION: Entry[] = [
  {
    when: "since Oct 2025",
    title: "BSc Software Engineering and Management",
    place: "Technische Universität Graz",
    text:
      "Semester 3, on track for the standard study duration" +
      (SHOW_GRADES ? ", grade average 1.6 (Austrian scale, 1 = best)" : "") +
      ". First two semesters completed in full, including Introduction to Structured Programming, Object-Oriented Programming 1, Data Structures and Algorithms, and Discrete Mathematics. Currently: OOP 2, System Level Programming, Algorithms and Games, Artificial Intelligence 1.",
  },
  {
    when: "Matura 2024",
    title: "Secondary school, IT focus",
    place: "BRG Keplerstraße, Graz",
    text: SHOW_GRADES ? "Grade average 1.0 (Austrian scale, 1 = best)." : "Graduated with the Matura in 2024.",
  },
];

export const EXPERIENCE: Entry[] = [
  {
    when: "since 2024",
    title: "Video Editor & Content Creator",
    place: "Self-employed",
    text: "Video editing and running a TikTok editing account with 54,000 followers.",
  },
  {
    when: "since 2025",
    title: "Clothing Reselling",
    place: "Self-employed",
    text: "Sourcing, selling, shipping and customer contact, all on my own.",
  },
  {
    when: "Oct 2024 – Jun 2025",
    title: "Civil Service",
    place: "ABZ Andritz",
    text: "Kitchen team; teamwork under time pressure and daily work with people with disabilities.",
  },
  {
    when: "Mar – Sep 2024",
    title: "Secretary",
    place: "Therapiezentrum Andritz",
    text: "Appointment scheduling, administration and customer contact.",
  },
];

export const LANGUAGES: { name: string; level: string }[] = [
  { name: "German", level: "native" },
  { name: "English", level: "C1" },
  { name: "Russian", level: "A1" },
  { name: "Latin", level: "4 years" },
];

export const OTHER: string[] = ["Election assistant in Andritz, at every election", "Gym, cycling, volleyball"];
