// What a result's message states, as a flat record beside it, so a caller (a GUI) needn't parse the words. Shared names:
//   px       how many pixels            frames   how many frames         frame    a frame's number
//   frameNos frame numbers, one for each entry the message lists          ms       a time or a length of time, in ms
//   share    a share, 0 to 1 (the words say it as a percentage)           gap      a distance in OKLab
//   min max  the limit the finding is under or over                       more     how many the words leave out
//   key layer parent split track asset part   names, as the art file has them
// The other names are the engine's own for what they hold (pairs, per1000, lone, every, withEvery, on, off, builds, shown).

/** A list of names is a string[]; a list of numbers lines up with it when the message lists entries. */
export type Values = Record<string, number | string | boolean | number[] | string[]>;

/** One part of a result's words: what kind of thing it says, and the values it states. */
export interface Told {
  kind: string;
  values?: Values;
}
