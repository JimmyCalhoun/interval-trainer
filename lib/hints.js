const recognition = "https://en.wikipedia.org/wiki/Interval_recognition";
const songs = "https://www.scales-chords.com/articles/Use-Songs-You-Know-to-Learn-Your-Musical-Intervals.html";
const flat3 = "https://blog.flat.io/music-theory-3-on-6-hearing-intervals/";
const flat6 = "https://blog.flat.io/music-theory-hearing-intervals-part-66/";
const elise = "https://www.mfiles.co.uk/scores/fur-elise.htm";

export const SONG_HINTS = {
  m2: {
    above: {
      song: "Fur Elise",
      cue: "Use the SECOND to THIRD opening notes: D-sharp up to E. The first two notes go down instead.",
      sources: [elise, recognition],
    },
    below: {
      song: "Fur Elise",
      cue: "Use the very first two notes: E down to D-sharp, a half step.",
      sources: [elise, songs],
    },
  },
  M2: {
    above: {
      song: "Happy Birthday to You",
      cue: "Use the SECOND to THIRD melody notes: '-py' to 'birth-'. The two syllables of Happy are the SAME pitch, not a rising second.",
      sources: [recognition],
    },
    below: {
      song: "Mary Had a Little Lamb",
      cue: "Use the first two melody notes: 'Mar-y'.",
      sources: [songs, recognition],
    },
  },
  m3: {
    above: {
      song: "Brahms' Lullaby",
      cue: "Skip the repeated opening pitch: use the SECOND to THIRD notes (A up to C in the linked F-major score). Alternative: the first two notes of Greensleeves.",
      sources: ["https://www.mfiles.co.uk/scores/brahms-lullaby.jpg", recognition],
    },
    below: {
      song: "Hey Jude",
      cue: "Use the first two vocal notes: 'Hey Jude'.",
      sources: [songs, recognition],
    },
  },
  M3: {
    above: {
      song: "When the Saints Go Marching In",
      cue: "Use the first two melody notes of the standard opening: 'Oh when'.",
      sources: [recognition],
    },
    below: {
      song: "Swing Low, Sweet Chariot",
      cue: "Use the first two melody notes: 'Swing low'.",
      sources: [songs, recognition],
    },
  },
  P4: {
    above: {
      song: "Amazing Grace",
      cue: "Use the first two notes: 'A-maz', from the pickup to the next syllable.",
      sources: [songs, recognition],
    },
    below: {
      song: "O Come, All Ye Faithful",
      cue: "Use 'come' down to 'all', the SECOND to THIRD melody notes. The opening O and come repeat the same pitch.",
      sources: [songs, recognition],
    },
  },
  TT: {
    above: {
      song: "The Simpsons Theme",
      cue: "Use the opening SUNG title: 'The' up to 'Simp-', not the instrumental accompaniment.",
      sources: [songs, recognition],
    },
    below: {
      song: "Black Sabbath (Black Sabbath)",
      cue: "In the opening guitar riff, high G drops to C-sharp. Use the downward leap AFTER the opening octave, not the low-to-high octave.",
      sources: [recognition, "https://en.wikipedia.org/wiki/Black_Sabbath_(song)"],
    },
  },
  P5: {
    above: {
      song: "Twinkle, Twinkle, Little Star",
      cue: "Use the SECOND to THIRD melody notes, from the end of the first Twinkle to the start of the second (C up to G in C major). The first two syllables repeat the same pitch.",
      sources: [recognition],
    },
    below: {
      song: "The Flintstones",
      cue: "Use the first two SUNG melody notes: 'Flint-stones', not the instrumental introduction.",
      sources: [songs, recognition],
    },
  },
  m6: {
    above: {
      song: "The Entertainer",
      cue: "Use the first E-to-C upward leap of the main strain, AFTER the four-bar introduction, not the recording's first two notes. Alternative: the first two vocal notes of Close Every Door.",
      sources: ["https://www.mfiles.co.uk/scores/The-Entertainer.htm", songs],
    },
    below: {
      song: "(Where Do I Begin?) Love Story",
      cue: "Use the first two melody notes of Francis Lai's theme: the opening piano descent, or 'Where do' in the vocal version.",
      sources: [flat6, songs],
    },
  },
  M6: {
    above: {
      song: "My Bonnie Lies Over the Ocean",
      cue: "Use the first two melody notes: 'My Bon-'.",
      sources: [songs, recognition],
    },
    below: {
      song: "Nobody Knows the Trouble I've Seen",
      cue: "Use the first two notes of the standard melody: 'No-bo-'.",
      sources: [recognition],
    },
  },
  m7: {
    above: {
      song: "Somewhere (West Side Story)",
      cue: "Use the first two vocal notes: 'There's a'. They make the leap directly: no middle note to skip. Alternative: the original Star Trek theme's opening featured melody leap, not its fanfare.",
      sources: [songs, flat3],
    },
    below: {
      song: "Watermelon Man",
      cue: "Use the first two horn melody notes of Herbie Hancock's theme: high E-flat down to lower F, ten semitones. Ignore the rhythm-section introduction.",
      sources: [flat6, recognition],
    },
  },
  M7: {
    above: {
      song: "Don't Know Why",
      cue: "Use Norah Jones's first two vocal notes: 'I wait-'.",
      sources: [songs, flat3],
    },
    below: {
      song: "I Love You (Cole Porter)",
      cue: "Use the first two melody notes of Cole Porter's song: 'I love'. Other songs with this title are not this reference.",
      sources: ["https://www.jazzguitarcomprehensive.com/rep/i-love-you", recognition],
    },
  },
  P8: {
    above: {
      song: "Over the Rainbow",
      cue: "Use the first two vocal notes: 'Some-where'.",
      sources: [songs, recognition],
    },
    below: {
      song: "Willow Weep for Me",
      cue: "Use the first two notes of Ann Ronell's standard melody: 'Wil-low'. Jazz embellishments may change the opening.",
      sources: [recognition, "https://www.allaboutjazz.com/willow-weep-for-me-by-ann-ronell"],
    },
  },
};
