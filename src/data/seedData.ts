import { BookProject, StoryBeat, ChapterStatus } from '../types';
import { STUDIO_ASSETS } from './embeddedAssets';

export const PIPELINE_STAGES: Array<{ id: ChapterStatus; label: string; short: string; color: string }> = [
  { id: 'concept', label: 'Concept', short: 'Concept', color: '#7c7267' },
  { id: 'outline', label: 'Outline', short: 'Outline', color: '#6b7280' },
  { id: 'drafting', label: 'Drafting', short: 'Drafting', color: '#b47c2b' },
  { id: 'first_draft', label: 'First Draft', short: '1st Draft', color: '#c46c2a' },
  { id: 'dev_edit', label: 'Dev Edit', short: 'Dev Edit', color: '#9a342d' },
  { id: 'revision', label: 'Revision', short: 'Revision', color: '#8b3a62' },
  { id: 'line_edit', label: 'Line Edit', short: 'Line Edit', color: '#6c4f9b' },
  { id: 'copyedit', label: 'Copyedit', short: 'Copyedit', color: '#3b6d9c' },
  { id: 'proofread', label: 'Proof / Galley', short: 'Proof', color: '#2b7a78' },
  { id: 'typeset', label: 'Typeset', short: 'Typeset', color: '#2e6a4f' },
  { id: 'ready', label: 'Ready to Print', short: 'Ready', color: '#1f7a4c' },
  { id: 'published', label: 'Published', short: 'Live', color: '#166534' },
];

export const STAGE_LABEL_MAP: Record<ChapterStatus, string> = PIPELINE_STAGES.reduce(
  (acc, s) => ({ ...acc, [s.id]: s.label }),
  {} as Record<ChapterStatus, string>
);

export const STAGE_COLOR_MAP: Record<ChapterStatus, string> = PIPELINE_STAGES.reduce(
  (acc, s) => ({ ...acc, [s.id]: s.color }),
  {} as Record<ChapterStatus, string>
);

export function createGlassMeridianBeats(framework: BookProject['activeFramework'], chapterIds: string[]): StoryBeat[] {
  const pick = (i: number) => chapterIds[Math.min(i, Math.max(0, chapterIds.length - 1))];
  if (framework === 'three_act') {
    return [
      { id: 'b3-1', framework, order: 1, act: 'Act I', label: 'Exposition & Ordinary World', targetPercent: 5, description: 'Establish Vaelora, the Glass Meridian observatory, and Seren’s quiet disgrace as a chart-mender.', linkedChapterId: pick(0), completed: true },
      { id: 'b3-2', framework, order: 2, act: 'Act I', label: 'Inciting Incident', targetPercent: 12, description: 'An unscheduled memory-tide washes a brass logbook ashore bearing Seren’s own handwriting from three years hence.', linkedChapterId: pick(0), completed: true },
      { id: 'b3-3', framework, order: 3, act: 'Act I', label: 'Plot Point One', targetPercent: 25, description: 'Mirembe reveals the sealed Ninth Meridian chart and Seren flees the Guild archive with Voss on her heels.', linkedChapterId: pick(1), completed: true },
      { id: 'b3-4', framework, order: 4, act: 'Act II', label: 'Rising Action & Allies', targetPercent: 38, description: 'Tamsin decodes the clockwork cipher inside the Salt Market while Voss discovers the Guild scrubbed his brother’s vessel.', linkedChapterId: pick(2), completed: true },
      { id: 'b3-5', framework, order: 5, act: 'Act II', label: 'Midpoint Reversal', targetPercent: 50, description: 'Cassian Bellweather does not suppress the tides—he harvests them to rewrite civic memory across the republic.', linkedChapterId: pick(3), completed: true },
      { id: 'b3-6', framework, order: 6, act: 'Act II', label: 'All Is Lost / Crisis', targetPercent: 75, description: 'The Great Astrolabe locks open during stormfall; Mirembe is detained and the original ledger burns.', linkedChapterId: pick(4), completed: false },
      { id: 'b3-7', framework, order: 7, act: 'Act III', label: 'Climax', targetPercent: 90, description: 'Seren and Voss realign the harbor lenses during the blue tide, restoring stolen names into open glass.', linkedChapterId: pick(5), completed: false },
      { id: 'b3-8', framework, order: 8, act: 'Act III', label: 'Resolution', targetPercent: 98, description: 'Vaelora wakes to its own unedited history; Seren sets sail past the western fog with an unmapped compass.', linkedChapterId: pick(5), completed: false },
    ];
  }
  if (framework === 'heros_journey') {
    return [
      { id: 'bh-1', framework, order: 1, act: 'Departure', label: 'Ordinary World', targetPercent: 5, description: 'Seren measures drifting silt lines from a cramped quay loft.', linkedChapterId: pick(0), completed: true },
      { id: 'bh-2', framework, order: 2, act: 'Departure', label: 'Call to Adventure', targetPercent: 12, description: 'The drowned chronometer returns with tomorrow’s tide mark etched inside.', linkedChapterId: pick(0), completed: true },
      { id: 'bh-3', framework, order: 3, act: 'Departure', label: 'Meeting the Mentor', targetPercent: 20, description: 'Archivist Mirembe Kalu unlocks the cedar-walled Vault of Forgotten Soundings.', linkedChapterId: pick(1), completed: true },
      { id: 'bh-4', framework, order: 4, act: 'Initiation', label: 'Crossing the Threshold', targetPercent: 28, description: 'Leaving charted waters to intercept the Ironclad Osprey.', linkedChapterId: pick(2), completed: true },
      { id: 'bh-5', framework, order: 5, act: 'Initiation', label: 'Tests, Allies & Enemies', targetPercent: 45, description: 'Tamsin Rook joins the plot; Captain Voss toggles between duty and conscience.', linkedChapterId: pick(3), completed: false },
      { id: 'bh-6', framework, order: 6, act: 'Initiation', label: 'The Ordeal', targetPercent: 68, description: 'Confronting Lord Bellweather beneath the ringing meridian bell.', linkedChapterId: pick(4), completed: false },
      { id: 'bh-7', framework, order: 7, act: 'Return', label: 'The Road Back & Resurrection', targetPercent: 88, description: 'Refusing the gilded lie and shattering the dampening prism.', linkedChapterId: pick(5), completed: false },
      { id: 'bh-8', framework, order: 8, act: 'Return', label: 'Return with the Elixir', targetPercent: 98, description: 'Open-registry charts returned to every fishing boat in the harbor.', linkedChapterId: pick(5), completed: false },
    ];
  }
  if (framework === 'seven_point') {
    return [
      { id: 'b7-1', framework, order: 1, act: 'Opening', label: 'Hook', targetPercent: 5, description: 'A harbor that remembers yesterday differently depending on which lantern burns.', linkedChapterId: pick(0), completed: true },
      { id: 'b7-2', framework, order: 2, act: 'Turn', label: 'Plot Turn 1', targetPercent: 20, description: 'Seren discovers her expulsion map was forged using Guild prism wax.', linkedChapterId: pick(1), completed: true },
      { id: 'b7-3', framework, order: 3, act: 'Pinch', label: 'Pinch Point 1', targetPercent: 35, description: 'Bellweather’s Harbor Magistrates seal the Old Quay and impound private sextants.', linkedChapterId: pick(2), completed: true },
      { id: 'b7-4', framework, order: 4, act: 'Center', label: 'Midpoint', targetPercent: 50, description: 'Seren shifts from hiding her mistake to hunting the true architect of the missing year.', linkedChapterId: pick(3), completed: true },
      { id: 'b7-5', framework, order: 5, act: 'Pinch', label: 'Pinch Point 2', targetPercent: 68, description: 'Voss’s own ship log goes blank right as the equinox storm breaks.', linkedChapterId: pick(4), completed: false },
      { id: 'b7-6', framework, order: 6, act: 'Turn', label: 'Plot Turn 2', targetPercent: 82, description: 'Tamsin realizes the missing minutes are stored inside the lighthouse mercury basin.', linkedChapterId: pick(4), completed: false },
      { id: 'b7-7', framework, order: 7, act: 'Close', label: 'Resolution', targetPercent: 96, description: 'The Glass Meridian rings clear at dawn; every lost vessel appears on the brass roll.', linkedChapterId: pick(5), completed: false },
    ];
  }
  // Default: Save the Cat (15 beats condensed cleanly to 12 actionable editorial beats)
  return [
    { id: 'stc-1', framework: 'save_the_cat', order: 1, act: 'Act I', label: 'Opening Image', targetPercent: 1, description: 'Twilight over Vaelora’s glass arches; Seren redrawing erased shorelines with steady defiance.', linkedChapterId: pick(0), completed: true },
    { id: 'stc-2', framework: 'save_the_cat', order: 2, act: 'Act I', label: 'Theme Stated', targetPercent: 5, description: '“A map does not preserve the truth,” Mirembe warns. “It decides which truths are permitted to survive.”', linkedChapterId: pick(0), completed: true },
    { id: 'stc-3', framework: 'save_the_cat', order: 3, act: 'Act I', label: 'Set-Up', targetPercent: 10, description: 'Seren’s fall from the Guild, the eerie calm of the memory-tides, and the missing month of winter.', linkedChapterId: pick(0), completed: true },
    { id: 'stc-4', framework: 'save_the_cat', order: 4, act: 'Act I', label: 'Catalyst', targetPercent: 12, description: 'A brine-locked copper tube arrives containing a meridian chart signed in Seren’s future hand.', linkedChapterId: pick(0), completed: true },
    { id: 'stc-5', framework: 'save_the_cat', order: 5, act: 'Act I', label: 'Debate', targetPercent: 20, description: 'Should she surrender the forged chart to Captain Voss or break her oath to enter the Restricted Vault?', linkedChapterId: pick(1), completed: true },
    { id: 'stc-6', framework: 'save_the_cat', order: 6, act: 'Act II', label: 'Break into Two', targetPercent: 25, description: 'Seren steals the master tide-glass key from Archivist Mirembe’s desk and descends into the harbor tunnels.', linkedChapterId: pick(1), completed: true },
    { id: 'stc-7', framework: 'save_the_cat', order: 7, act: 'Act II', label: 'B Story', targetPercent: 30, description: 'Uneasy partnership with Captain Henrik Voss—whose loyalty to law collides with his vanished brother.', linkedChapterId: pick(2), completed: true },
    { id: 'stc-8', framework: 'save_the_cat', order: 8, act: 'Act II', label: 'Fun and Games', targetPercent: 40, description: 'Night-roof chases with Tamsin Rook, decoding brass clockwork ciphers across the Salt Market.', linkedChapterId: pick(2), completed: false },
    { id: 'stc-9', framework: 'save_the_cat', order: 9, act: 'Act II', label: 'Midpoint', targetPercent: 50, description: 'False victory at the Astrolabe Gala: Seren uncovers Cassian’s prism ledger—and realizes the entire harbor is awake to be rewritten.', linkedChapterId: pick(3), completed: false },
    { id: 'stc-10', framework: 'save_the_cat', order: 10, act: 'Act II', label: 'Bad Guys Close In', targetPercent: 68, description: 'Magistrates raid the loft; Voss faces court-martial; the memory-tide rises ten feet above the stone quay.', linkedChapterId: pick(4), completed: false },
    { id: 'stc-11', framework: 'save_the_cat', order: 11, act: 'Act II', label: 'All Is Lost / Dark Night', targetPercent: 78, description: 'Mirembe takes the blame to buy Seren an hour; the copper tube shatters in the gale.', linkedChapterId: pick(4), completed: false },
    { id: 'stc-12', framework: 'save_the_cat', order: 12, act: 'Act III', label: 'Finale & Closing Image', targetPercent: 92, description: 'Ascending the Great Arch to invert the brass lenses, restoring the city’s memory and echoing the opening harbor under bright amber dawn.', linkedChapterId: pick(5), completed: false },
  ];
}

/**
 * Create a plot-neutral framework scaffold for a real project. These are structural
 * prompts, not invented canon; AI Author can refine them into reviewed, canon-grounded
 * beats from the manuscript, chapter plans, plot threads, and timeline.
 */
export function createFrameworkBeats(framework: BookProject['activeFramework']): StoryBeat[] {
  type BeatTemplate = { act: string; label: string; targetPercent: number; purpose: string };
  const templates: Record<BookProject['activeFramework'], BeatTemplate[]> = {
    save_the_cat: [
      { act: 'Act I', label: 'Opening Image', targetPercent: 1, purpose: 'Show the protagonist’s starting condition and the story’s central contrast.' },
      { act: 'Act I', label: 'Theme Stated', targetPercent: 5, purpose: 'Surface the story’s central question or lesson without resolving it.' },
      { act: 'Act I', label: 'Set-Up', targetPercent: 10, purpose: 'Establish the protagonist, their world, needs, flaws, and key relationships.' },
      { act: 'Act I', label: 'Catalyst', targetPercent: 12, purpose: 'Introduce the event that disrupts the existing situation.' },
      { act: 'Act I', label: 'Debate', targetPercent: 20, purpose: 'Show the protagonist weighing the cost and risk of responding.' },
      { act: 'Act II', label: 'Break into Two', targetPercent: 25, purpose: 'Commit the protagonist to a new course of action.' },
      { act: 'Act II', label: 'B Story', targetPercent: 30, purpose: 'Develop a relationship or secondary thread that pressures the central theme.' },
      { act: 'Act II', label: 'Fun and Games', targetPercent: 40, purpose: 'Deliver the premise’s distinctive situations while escalating consequences.' },
      { act: 'Act II', label: 'Midpoint', targetPercent: 50, purpose: 'Create a consequential reversal that changes the protagonist’s understanding or stakes.' },
      { act: 'Act II', label: 'Bad Guys Close In', targetPercent: 68, purpose: 'Tighten external opposition and internal conflict in cause-and-effect sequence.' },
      { act: 'Act II', label: 'All Is Lost / Dark Night', targetPercent: 78, purpose: 'Force a meaningful loss and the realization needed for the final choice.' },
      { act: 'Act III', label: 'Finale & Closing Image', targetPercent: 92, purpose: 'Resolve the central conflict through the protagonist’s changed choices and echo the opening.' },
    ],
    three_act: [
      { act: 'Act I', label: 'Exposition & Ordinary World', targetPercent: 5, purpose: 'Establish the protagonist, setting, desire, and pressure in the status quo.' },
      { act: 'Act I', label: 'Inciting Incident', targetPercent: 12, purpose: 'Disrupt the status quo with a story-specific event.' },
      { act: 'Act I', label: 'Plot Point One', targetPercent: 25, purpose: 'Close off the old path and commit the protagonist to the central conflict.' },
      { act: 'Act II', label: 'Rising Action & Allies', targetPercent: 38, purpose: 'Escalate obstacles, choices, and relationships as the protagonist pursues a goal.' },
      { act: 'Act II', label: 'Midpoint Reversal', targetPercent: 50, purpose: 'Shift the stakes or understanding in a way that redirects the story.' },
      { act: 'Act II', label: 'Crisis / All Is Lost', targetPercent: 75, purpose: 'Bring the protagonist to the costliest choice or apparent defeat.' },
      { act: 'Act III', label: 'Climax', targetPercent: 90, purpose: 'Resolve the central conflict through an irreversible, character-driven action.' },
      { act: 'Act III', label: 'Resolution', targetPercent: 98, purpose: 'Show the consequences and the new equilibrium.' },
    ],
    heros_journey: [
      { act: 'Departure', label: 'Ordinary World', targetPercent: 5, purpose: 'Show the protagonist’s starting world and unresolved need.' },
      { act: 'Departure', label: 'Call to Adventure', targetPercent: 12, purpose: 'Present the challenge that calls the protagonist beyond the familiar.' },
      { act: 'Departure', label: 'Mentor / Refusal', targetPercent: 20, purpose: 'Test the call through guidance, resistance, or both.' },
      { act: 'Initiation', label: 'Crossing the Threshold', targetPercent: 28, purpose: 'Show the protagonist’s committed entry into unfamiliar stakes.' },
      { act: 'Initiation', label: 'Tests, Allies & Enemies', targetPercent: 45, purpose: 'Use story-specific trials to develop alliances and opposition.' },
      { act: 'Initiation', label: 'The Ordeal', targetPercent: 68, purpose: 'Force a confrontation with the deepest external or internal danger.' },
      { act: 'Return', label: 'Road Back & Resurrection', targetPercent: 88, purpose: 'Test whether the protagonist has truly changed under final pressure.' },
      { act: 'Return', label: 'Return with the Elixir', targetPercent: 98, purpose: 'Show what the protagonist brings back and how the world has changed.' },
    ],
    seven_point: [
      { act: 'Opening', label: 'Hook', targetPercent: 5, purpose: 'Establish the protagonist’s initial state and a compelling story question.' },
      { act: 'Turn', label: 'Plot Turn 1', targetPercent: 20, purpose: 'Introduce the central conflict and propel the protagonist into action.' },
      { act: 'Pinch', label: 'Pinch Point 1', targetPercent: 35, purpose: 'Make the opposition and consequences concrete.' },
      { act: 'Center', label: 'Midpoint', targetPercent: 50, purpose: 'Shift the protagonist from reaction to purposeful pursuit, or reverse that direction.' },
      { act: 'Pinch', label: 'Pinch Point 2', targetPercent: 68, purpose: 'Increase pressure and expose the cost of failure.' },
      { act: 'Turn', label: 'Plot Turn 2', targetPercent: 82, purpose: 'Provide the insight, tool, or decision needed for the climax.' },
      { act: 'Close', label: 'Resolution', targetPercent: 96, purpose: 'Resolve the central story question and establish the changed state.' },
    ],
  };

  const generatedAt = Date.now().toString(36);
  return templates[framework].map((template, index) => ({
    id: `beat-${framework}-${generatedAt}-${index + 1}`,
    framework,
    order: index + 1,
    act: template.act,
    label: template.label,
    targetPercent: template.targetPercent,
    description: `${template.purpose} Replace this structural prompt with a plot-specific event grounded in your story.`,
    completed: false,
  }));
}

export const SEED_BOOK_ID = 'book-glass-meridian';

export const SEED_BOOKS: BookProject[] = [
  {
    id: SEED_BOOK_ID,
    title: 'The Glass Meridian',
    subtitle: 'A Novel of Tides, Ink, and Stolen Memory',
    genre: 'Literary Speculative Thriller',
    targetTotalWords: 85000,
    createdAt: '2026-08-14T09:00:00Z',
    updatedAt: '2026-12-16T08:42:00Z',
    activeFramework: 'save_the_cat',
    team: [
      {
        id: 'tm-author',
        name: 'Elena Vance',
        initials: 'EV',
        role: 'author',
        roleLabel: 'Lead Author',
        email: 'elena@folio-press.example',
        color: '#9a342d',
        permissions: ['write', 'edit', 'approve_final', 'manage_team', 'publish'],
        status: 'online',
        bio: 'Author of The Glass Meridian and former maritime historian. Oversees narrative voice, canon decisions, and final galley approval.',
      },
      {
        id: 'tm-dev',
        name: 'Marcus Thorne',
        initials: 'MT',
        role: 'dev_editor',
        roleLabel: 'Developmental Editor',
        email: 'marcus@folio-press.example',
        color: '#a87528',
        permissions: ['comment', 'suggest', 'reorder_chapters', 'manage_beats'],
        status: 'reviewing',
        bio: 'Specializes in high-tension structural pacing, dual-POV rhythm, and Act II midpoint escalation.',
      },
      {
        id: 'tm-line',
        name: 'Priya Nair',
        initials: 'PN',
        role: 'line_editor',
        roleLabel: 'Line & Copy Editor',
        email: 'priya@folio-press.example',
        color: '#6c4f9b',
        permissions: ['edit', 'comment', 'suggest', 'run_proofread'],
        status: 'online',
        bio: 'Guards cadence, syntactic variety, US/UK house style consistency, and proper-noun canon.',
      },
      {
        id: 'tm-proof',
        name: 'Clara Lindqvist',
        initials: 'CL',
        role: 'proofreader',
        roleLabel: 'Senior Proofreader',
        email: 'clara@folio-press.example',
        color: '#2b7a78',
        permissions: ['comment', 'suggest', 'run_proofread', 'sign_galley'],
        status: 'offline',
        bio: 'Cold-eye galley reader focused on typographic hygiene, punctuation, widowed lines, and continuity slips.',
      },
      {
        id: 'tm-art',
        name: 'Julian Okafor',
        initials: 'JO',
        role: 'art_director',
        roleLabel: 'Art Director & Illustrator',
        email: 'julian@folio-press.example',
        color: '#3b6d9c',
        permissions: ['manage_visuals', 'comment', 'upload_cover'],
        status: 'online',
        bio: 'Leads oil-painted character dossiers, jacket composition, map plates, and interior chapter ornaments.',
      },
      {
        id: 'tm-type',
        name: 'Tomas Lind',
        initials: 'TL',
        role: 'typesetter',
        roleLabel: 'Book Typesetter',
        email: 'tomas@folio-press.example',
        color: '#2e6a4f',
        permissions: ['manage_galley', 'export_print', 'comment'],
        status: 'offline',
        bio: 'Designs print interiors, running heads, baseline grids, EPUB3 CSS, and IngramSpark PDF/X-1a preflight.',
      },
      {
        id: 'tm-pub',
        name: 'Nadia Al-Mansoor',
        initials: 'NA',
        role: 'publisher',
        roleLabel: 'Publishing Director',
        email: 'nadia@folio-press.example',
        color: '#8b3a62',
        permissions: ['approve_final', 'manage_metadata', 'manage_team', 'publish'],
        status: 'reviewing',
        bio: 'Directs ISBN allocation, rights licensing, ARC distribution, launch calendar, and distributor royalty models.',
      },
    ],
    characters: [
      {
        id: 'char-seren',
        name: 'Seren Caldera',
        aliases: ['The Disgraced Cartographer', 'Quay-Mender'],
        role: 'protagonist',
        tagline: 'Draws the coastlines the city tries to forget.',
        age: '30',
        occupation: 'Former First Cartographer, Meridian Guild (now independent chart-mender)',
        origin: 'Lower Lantern Quay, Vaelora',
        status: 'alive',
        portraitUrl: STUDIO_ASSETS.seren,
        accentColor: '#9a342d',
        palette: ['#2B3A42', '#7E5A3C', '#C9A25B', '#D9CBB5', '#8E352B'],
        visualSpecs: {
          heightBuild: '5\'7" (170 cm), lean, ink-calloused fingers, steady posture',
          hair: 'Dark chestnut, loosely pinned up with a tarnished brass compass hairpin; stray windblown locks',
          eyes: 'Observant hazel with warm gold flecks',
          distinguishingMarks: 'Fine white scar across left knuckle from a shattered sounding glass; faint cobalt ink stains along right thumb',
          wardrobeSignature: 'Weathered charcoal wool greatcoat, ivory linen shirt, miniature brass sextant collar clasp, saddle-leather chart satchel',
          silhouetteNotes: 'High collared coat, angled satchel strap breaking symmetry, vertical hairpin silhouette for instant recognition in silhouettes',
          artStylePrompt: '19th-century oil painting realism, warm candlelight rim, textured canvas brushstrokes, museum editorial portrait',
          aiImagePrompt: 'Portrait oil painting of a resolute 30-year-old female maritime cartographer, chestnut hair pinned with brass compass hairpin, weathered charcoal wool coat over cream linen shirt, brass sextant clasp, leather map satchel, warm harbor lantern glow, muted sepia parchment studio backdrop, painterly realism, no text',
        },
        visualReferences: [
          { id: 'vr-s1', label: 'Compass Hairpin', caption: 'Functional pocket-needle forged by her late father; ticks slightly west near prisms.', category: 'prop', paletteHex: '#C9A25B' },
          { id: 'vr-s2', label: 'Greatcoat Cut', caption: 'Salt-cured heavy wool dyed slate-charcoal with reinforced brass buttons and inner scroll pockets.', category: 'costume', paletteHex: '#2B3A42' },
          { id: 'vr-s3', label: 'Candlelit Rim Lighting', caption: 'Warm key light at 45° evoking harbor lanterns against cool twilight tide reflections.', category: 'lighting', paletteHex: '#D9CBB5' },
          { id: 'vr-s4', label: 'Watchful Resolve', caption: 'Rarely smiles fully; tension held between brow lines while eyes measure distance.', category: 'expression', paletteHex: '#7E5A3C' },
        ],
        psychology: {
          archetype: 'The Reluctant Truth-Seeker',
          mbti: 'INTJ',
          enneagram: '5w6 — The Investigator',
          coreDesire: 'To prove her exiled sounding charts were accurate and reclaim her father’s lost vessel.',
          coreFear: 'That her own memory has been altered—and that she cannot trust what she records.',
          ghostWound: 'Blamed for the wreck of the lantern-barque *Halcyon* after refusing to alter a depth line.',
          misbeliefLie: '“Only cold geometry is trustworthy; attachment blinds the eye.”',
          truthNeeded: 'Memory is kept alive by witnesses who dare to stand beside one another, not ink alone.',
          arcType: 'positive',
          arcSummary: 'Moves from isolated precision and self-protection to shared vulnerability, exposing the Guild even if it erases her standing.',
          moralAlignment: 'Neutral Good',
        },
        voice: {
          speechPattern: 'Clipped, precise sentences grounded in physical bearings, distances, and sensory craft.',
          vocabularyLevel: 'Elevated technical-maritime blended with plain harbor idiom.',
          verbalTics: 'Measures pauses against footsteps or lantern oil; deflects emotion by correcting small facts.',
          sampleLine: '“The tide did not turn early, Captain. Someone filed a notch off the brass gauge—and hoped we would blame the sea.”',
        },
        relationships: [
          { targetId: 'char-voss', label: 'Wary Ally', dynamic: 'complex', intensity: 4, notes: 'He signed her expulsion warrant, yet both lost someone to the same missing winter.' },
          { targetId: 'char-mirembe', label: 'Secret Mentor', dynamic: 'mentor', intensity: 5, notes: 'The only Guild elder who kept Seren’s original parchment out of the brazier.' },
          { targetId: 'char-cassian', label: 'Sworn Adversary', dynamic: 'enemy', intensity: 5, notes: 'Ordered her blacklisting; suspects she remembers the Ninth Meridian.' },
          { targetId: 'char-tamsin', label: 'Street Informant', dynamic: 'ally', intensity: 3, notes: 'Pays Tamsin in salvaged spring steel and honest warnings.' },
        ],
        bio: 'Raised beneath the humming gears of the Great Arch, Seren Caldera rose to First Cartographer before her twenty-seventh birthday. When she refused to sign off on a falsified sounding that routed the merchant fleet into a calm dead-zone, she was stripped of Guild ink and consigned to repairing fishing charts on Lower Lantern Quay.',
        notes: 'Keep her tactile relationship with tools active in scenes—nib scratch, brass weight, wet chalk.',
      },
      {
        id: 'char-voss',
        name: 'Captain Henrik Voss',
        aliases: ['The Ironclad Warden', 'Voss of the Osprey'],
        role: 'ally',
        tagline: 'Enforces the republic’s law until the law forgets his own blood.',
        age: '42',
        occupation: 'Senior Tide-Warden, Harbor Patrol',
        origin: 'North Reach Naval Yard',
        status: 'alive',
        portraitUrl: STUDIO_ASSETS.voss,
        accentColor: '#3b6d9c',
        palette: ['#1E2C38', '#4A5B64', '#B59B69', '#8A949A', '#3B2F28'],
        visualSpecs: {
          heightBuild: '6\'1" (185 cm), broad-shouldered, economical military stance',
          hair: 'Dark iron-grey cropped close; neatly trimmed salt-and-pepper beard',
          eyes: 'Storm-slate grey, heavily lidded from night watches',
          distinguishingMarks: 'Silver crescent scar curving beside right temple from a rigging snap',
          wardrobeSignature: 'Double-breasted slate-blue wool naval coat, high collar, matte brass buttons, oil-stained leather gloves',
          silhouetteNotes: 'Squared shoulders, crisp upright neck, cloak flare restrained even in harbor wind',
          artStylePrompt: 'Northern European maritime oil portrait, cool overcast harbor daylight, restrained tonal brushwork',
          aiImagePrompt: 'Oil painting portrait of a stern 42-year-old naval captain in dark slate-blue late 19th-century maritime coat with antique brass buttons, salt-and-pepper beard, weathered face, subtle temple scar, haunted grey eyes, muted slate-olive coastal background, museum realism, no text',
        },
        visualReferences: [
          { id: 'vr-v1', label: 'Warden Greatcoat', caption: 'Heavy storm wool lined with waxed canvas; missing its top brass insignia after Chapter 4.', category: 'costume', paletteHex: '#1E2C38' },
          { id: 'vr-v2', label: 'Logbook Key', caption: 'Heavy iron ring worn inside his waistcoat; unlocks harbor chain-gates.', category: 'prop', paletteHex: '#B59B69' },
        ],
        psychology: {
          archetype: 'The Torn Sentinel',
          mbti: 'ISTJ',
          enneagram: '1w9 — The Reformer',
          coreDesire: 'Order that protects the ordinary crews who cannot afford politics.',
          coreFear: 'That his years of quiet obedience made him complicit in erasing his younger brother.',
          ghostWound: 'Watched the harbor bell ring out a calm evening when he could swear a cutter sank outside the breakwater.',
          misbeliefLie: '“Stability is worth a few sealed pages.”',
          truthNeeded: 'A peace built on forgetting is merely a slower shipwreck.',
          arcType: 'positive',
          arcSummary: 'Transitions from the Guild’s most disciplined hound to the man who opens the sea-gates against direct orders.',
          moralAlignment: 'Lawful Neutral → Lawful Good',
        },
        voice: {
          speechPattern: 'Low, unhurried, declarative. Asks one sharp question instead of three soft ones.',
          vocabularyLevel: 'Naval command economy; avoids metaphor until deeply shaken.',
          verbalTics: 'Rests thumb against his missing middle glove button when lying.',
          sampleLine: '“I do not need to believe your map, Caldera. I only need to know why the harbor log says Tuesday never happened.”',
        },
        relationships: [
          { targetId: 'char-seren', label: 'Reluctant Partner', dynamic: 'complex', intensity: 4, notes: 'Distrusts her recklessness yet respects her nerve.' },
          { targetId: 'char-cassian', label: 'Superior & Handler', dynamic: 'rival', intensity: 4, notes: 'Owes Cassian his commission; begins tracing discrepancies in Cassian’s orders.' },
        ],
        bio: 'Decorated twice for rescues along the Outer Breakwater, Henrik Voss spent fifteen years believing the Meridian Guild was the thin brass line keeping Vaelora from chaos. When Seren shows him a tide-stamp matching his vanished brother’s watch, his certainty fractures.',
        notes: 'Check Chapter 2 dialogue pass—Marcus wants slightly warmer restraint in the dockside exchange.',
      },
      {
        id: 'char-mirembe',
        name: 'Archivist Mirembe Kalu',
        aliases: ['Keeper of Sealed Charts', 'Lady of Cedar Hall'],
        role: 'mentor',
        tagline: 'Memorizes every line the Guild pays her to strike through.',
        age: '58',
        occupation: 'Chief Archivist, Vault of Forgotten Soundings',
        origin: 'Coastal Trade Port of Lamu-Vael / Southern Archipelago',
        status: 'alive',
        portraitUrl: STUDIO_ASSETS.mirembe,
        accentColor: '#a87528',
        palette: ['#5D1F20', '#2E1E16', '#D4A85B', '#F0E4CF', '#6D4B3A'],
        visualSpecs: {
          heightBuild: '5\'5" (165 cm), composed carriage, unhurried deliberate gesture',
          hair: 'Silver-threaded braids coiled in an architectural crown updo',
          eyes: 'Deep obsidian brown, sharp and merciful at once',
          distinguishingMarks: 'Brass-rimmed half-moon spectacles on a braided gold chain; small archival seal ring on left index finger',
          wardrobeSignature: 'Embroidered oxblood velvet scholar cloak over ivory silk stand-collar blouse',
          silhouetteNotes: 'Crown silhouette balanced by draped velvet shoulders; spectacles catch single spark of lamp light',
          artStylePrompt: 'Masterwork chiaroscuro oil portrait, warm library gold and deep umber shadows, tactile velvet brushwork',
          aiImagePrompt: 'Oil painting portrait of a dignified 58-year-old East African female royal archivist, silver-threaded braided crown hair, wise dark eyes, brass half-moon spectacles on gold chain, embroidered oxblood velvet and cream silk scholar cloak, warm library chiaroscuro lighting, sepia-gold painterly background, no text',
        },
        visualReferences: [
          { id: 'vr-m1', label: 'Oxblood Scholar Cloak', caption: 'Embroidery along the hem secretly encodes obsolete latitude coordinates.', category: 'costume', paletteHex: '#5D1F20' },
          { id: 'vr-m2', label: 'Half-Moon Spectacles', caption: 'Ground with layered amber glass—allows reading prism-ink under lamplight.', category: 'prop', paletteHex: '#D4A85B' },
        ],
        psychology: {
          archetype: 'The Subversive Custodian',
          mbti: 'INFJ',
          enneagram: '9w1 — The Peacemaker',
          coreDesire: 'To pass the unredacted memory of the republic into hands bold enough to publish it.',
          coreFear: 'That waiting for the safe moment meant dying before the safe moment arrived.',
          ghostWound: 'Surrendered her predecessor’s journals twenty years ago to keep her apprentices safe.',
          misbeliefLie: '“Patience alone outlasts empire.”',
          truthNeeded: 'Quiet stewardship must eventually risk daylight.',
          arcType: 'flat',
          arcSummary: 'Steadfast moral anchor who shifts from hidden resistance to open sacrifice in Act II.',
          moralAlignment: 'Neutral Good',
        },
        voice: {
          speechPattern: 'Apothegmatic, calm, laced with dry warmth and layered historical allusion.',
          vocabularyLevel: 'Scholarly, rhythmic, lyrical without ornament.',
          verbalTics: 'Lowers her spectacles slightly to test whether a speaker means their claim.',
          sampleLine: '“Ink dries quickly in sunlit rooms, child. That is why empires prefer cold cellars.”',
        },
        relationships: [
          { targetId: 'char-seren', label: 'Chosen Heir', dynamic: 'mentor', intensity: 5, notes: 'Secretly mentored Seren’s father and now risks everything for Seren.' },
          { targetId: 'char-cassian', label: 'Cold Nemesis', dynamic: 'rival', intensity: 5, notes: 'Two chess players who drink tea across the same polished mahogany table.' },
        ],
        bio: 'Born into a dynasty of southern sea-linguists, Mirembe Kalu has tended the Vault of Forgotten Soundings for thirty-two years. Every chart ordered destroyed by the Director leaves a faint carbon rubbing stitched inside the hems of her archival robes.',
        notes: 'Ensure her clothing-hem detail pays off in Chapter 5 when Tamsin decodes the coordinates!',
      },
      {
        id: 'char-cassian',
        name: 'Lord Cassian Bellweather',
        aliases: ['The Glass Director', 'First Meridian'],
        role: 'antagonist',
        tagline: 'Believes a city that cannot mourn can never burn.',
        age: '48',
        occupation: 'High Director, The Meridian Guild',
        origin: 'High Terrace Estates, Vaelora',
        status: 'alive',
        portraitUrl: STUDIO_ASSETS.cassian,
        accentColor: '#5b2231',
        palette: ['#181619', '#4A1822', '#C29A45', '#D6CEC4', '#3D3129'],
        visualSpecs: {
          heightBuild: '5\'11" (180 cm), impeccably tailored, stillness that unsettles rooms',
          hair: 'Dark charcoal streaked neatly with silver at the temples, swept straight back',
          eyes: 'Pale calculating amber',
          distinguishingMarks: 'Always wears a faint ivory silk glove on his left hand—old mercury burn beneath',
          wardrobeSignature: 'Obsidian silk waistcoat, burgundy cravat, antique gold pocket-watch chain with prism fob',
          silhouetteNotes: 'Sharp vertical lines, razor shoulders, immaculate contrast between dark wool and pale skin',
          artStylePrompt: 'Rembrandt side-lit aristocratic oil portrait, dramatic dark umber shadows, crisp gilded highlights',
          aiImagePrompt: 'Oil painting portrait of an aristocratic 48-year-old guild director man, pale composed face, swept-back silver-streaked dark hair, calculating amber eyes, obsidian silk waistcoat, dark burgundy cravat, gold pocket watch chain, Rembrandt lighting, umber studio background, fine art realism, no text',
        },
        visualReferences: [
          { id: 'vr-c1', label: 'Prism Watch Fob', caption: 'Miniaturized tuning lens that damps minor tremors in glass lanterns.', category: 'prop', paletteHex: '#C29A45' },
          { id: 'vr-c2', label: 'Rembrandt Side Light', caption: 'Keep half of his face in velvet shadow across promotional art.', category: 'lighting', paletteHex: '#181619' },
        ],
        psychology: {
          archetype: 'The Benevolent Tyrant',
          mbti: 'ENTJ',
          enneagram: '8w9 — The Strategist',
          coreDesire: 'To cure Vaelora permanently of civic grief and maritime war through controlled memory-tides.',
          coreFear: 'That one unedited tragedy will plunge the republic back into the Salt Riots.',
          ghostWound: 'Lost his sister during the Harbor Fire before the first dampening lens was raised.',
          misbeliefLie: '“If I carry the memory alone, the city gets to be innocent.”',
          truthNeeded: 'A people robbed of their pain are robbed of their agency to prevent the next fire.',
          arcType: 'negative',
          arcSummary: 'Hardens from suave pragmatist to desperate zealot willing to erase an entire night of harbor life.',
          moralAlignment: 'Lawful Evil',
        },
        voice: {
          speechPattern: 'Velvet courtesy masking absolute finality. Never raises his voice.',
          vocabularyLevel: 'Patrician, surgical, diplomatic.',
          verbalTics: 'Consults his pocket-watch before answering moral objections.',
          sampleLine: '“I did not steal their history, Miss Caldera. I simply weighed the ballast required to keep them afloat.”',
        },
        relationships: [
          { targetId: 'char-seren', label: 'Obsession / Threat', dynamic: 'enemy', intensity: 5, notes: 'Offered her reinstatement twice; knows she holds the missing sounding formula.' },
          { targetId: 'char-mirembe', label: 'Tolerated Rival', dynamic: 'rival', intensity: 5, notes: 'Respects her intellect enough to fear retiring her too loudly.' },
          { targetId: 'char-voss', label: 'Useful Blade', dynamic: 'rival', intensity: 3, notes: 'Underestimates Voss’s private grief.' },
        ],
        bio: 'Son of the architect who built the Great Glass Arch, Cassian inherited both a fracturing harbor and a dangerous scientific miracle: refractive mercury prisms capable of lifting grief—and inconvenient treaties—straight off the evening tide.',
        notes: 'Make sure readers briefly sympathize with his argument during Chapter 4 gala scene.',
      },
      {
        id: 'char-tamsin',
        name: 'Tamsin Rook',
        aliases: ['The Brass Sparrow', 'Bell-Runner'],
        role: 'supporting',
        tagline: 'Fixes watches, steals ciphers, and never misses a rooftop jump.',
        age: '22',
        occupation: 'Apprentice Horologist & Undercover Courier',
        origin: 'Salt Market Alleyways, East Quay',
        status: 'alive',
        portraitUrl: STUDIO_ASSETS.tamsin,
        accentColor: '#b4692c',
        palette: ['#2F3542', '#A8522E', '#C99746', '#6A4E3C', '#E4C294'],
        visualSpecs: {
          heightBuild: '5\'3" (160 cm), wiry, quick kinetic posture',
          hair: 'Tousled copper-auburn curls caught loosely behind one ear',
          eyes: 'Bright sharp green-amber, perpetually amused',
          distinguishingMarks: 'Light streak of graphite oil across left cheekbone; brass jeweler’s loupe resting on forehead',
          wardrobeSignature: 'Scuffed dark leather vest over rolled indigo shirt, copper gear brooch, fingerless grip mittens',
          silhouetteNotes: 'Compact energetic crouch, protruding loupe lens, slung tool belt',
          artStylePrompt: 'Expressive amber-lit workshop oil painting, lively visible impasto brushwork, warm ochre shadows',
          aiImagePrompt: 'Oil painting portrait of a clever 22-year-old female street clockmaker and courier, tousled copper-auburn hair, brass jeweler loupe on forehead, dark leather vest over indigo shirt, copper gear brooch, faint smudge on cheek, warm amber workshop glow, muted charcoal-ochre background, painterly realism, no text',
        },
        visualReferences: [
          { id: 'vr-t1', label: 'Jeweler Loupe', caption: 'Triple-stacked lens calibrated for reading micro-engraved cipher teeth.', category: 'prop', paletteHex: '#C99746' },
          { id: 'vr-t2', label: 'Workshop Glow', caption: 'Rich sodium-amber lamp light contrasting against indigo rolled sleeves.', category: 'lighting', paletteHex: '#E4C294' },
        ],
        psychology: {
          archetype: 'The Trickster Ally',
          mbti: 'ENTP',
          enneagram: '7w8 — The Enthusiast',
          coreDesire: 'Enough coin and leverage to buy her mother out of the Guild glass-kilns.',
          coreFear: 'Being caged inside someone else’s clockwork schedule.',
          ghostWound: 'Grew up noticing how merchants mysteriously forgot debts owed to her family after lantern curfew.',
          misbeliefLie: '“Never stay attached to a losing cause.”',
          truthNeeded: 'Some bells are worth ringing even when the roof gives way.',
          arcType: 'positive',
          arcSummary: 'Shifts from cynical mercenary courier to the heartbeat of the underground press.',
          moralAlignment: 'Chaotic Good',
        },
        voice: {
          speechPattern: 'Fast, witty, peppered with mechanical metaphors and street contraction.',
          vocabularyLevel: 'Vernacular Salt Market argot crossed with horological precision.',
          verbalTics: 'Clicks her loupe shut for punctuation before dropping bad news.',
          sampleLine: '“Good news: I unlocked the Guild cylinder. Bad news: whoever winds it next gets a visit from the Harbor Guard in about ninety seconds.”',
        },
        relationships: [
          { targetId: 'char-seren', label: 'Partner in Mischief', dynamic: 'ally', intensity: 4, notes: 'Admires Seren’s refusal to bow; steals her biscuits relentlessly.' },
          { targetId: 'char-voss', label: 'Mutual Suspicion', dynamic: 'rival', intensity: 2, notes: 'Calls him “Iron Buttons” behind his back and occasionally to his face.' },
        ],
        bio: 'Operating from a loft above an abandoned spice press in the Salt Market, Tamsin sells discreet clock repairs by day and decoded Guild dispatch cylinders by night.',
        notes: 'Introduce comic relief carefully in Chapter 3 without undercutting the claustrophobia.',
      },
    ],
    codex: [
      {
        id: 'cx-vaelora',
        name: 'Vaelora',
        category: 'location',
        summary: 'Independent maritime republic built inside a limestone bay spanned by brass observatory arches.',
        details: 'Founded three centuries ago by glassblowers and hydrographers, Vaelora governs trade between the northern iron fjords and the southern spice archipelagos. Its skyline is dominated by the Great Glass Arch—an engineering marvel whose rotating lenses once helped fogbound fleets find anchorage before the Guild discovered their stranger optical property.',
        tags: ['harbor', 'republic', 'setting', 'act-1'],
        relatedIds: ['cx-meridian-guild', 'cx-glass-arch'],
        pronunciation: 'vay-LOH-rah',
        era: '1894 (Guild Year 114)',
        color: '#3b6d9c',
        spellcheckSafe: true,
      },
      {
        id: 'cx-glass-arch',
        name: 'The Great Glass Arch',
        category: 'artifact',
        summary: 'Colossal brass-and-quartz meridian spanning the harbor mouth, housing the dampening prisms.',
        details: 'Standing 240 feet above low water, the Arch aligns with the harbor’s twin beacons at zenith. Officially, its mercury-lined lenses disperse coastal storm glare. Secretly, when rotated past the ninth degree, the glass condenses ambient human recollections into dense sea-fog known locally as the memory-tide.',
        tags: ['landmark', 'prism', 'climax'],
        relatedIds: ['cx-vaelora', 'cx-memory-tide'],
        color: '#a87528',
        spellcheckSafe: true,
      },
      {
        id: 'cx-memory-tide',
        name: 'Memory-Tide',
        category: 'system',
        summary: 'Bioluminescent golden sea-fog that lifts unanchored recollections when the Arch lenses lock.',
        details: 'Hard rules of the system: (1) Memory-tides only rise during slack water under mercury refraction. (2) Paper inked with iron-gall blurs; only beeswax-sealed parchment and brass engravings survive unaltered. (3) Erased memories return abruptly as physical déjà vu if the original prism is inverted within thirty lunar cycles. (4) Exposure leaves a lingering ozone-and-salt taste on the tongue.',
        tags: ['magic-system', 'physics', 'hard-rules'],
        relatedIds: ['cx-glass-arch', 'cx-meridian-guild'],
        color: '#2b7a78',
        spellcheckSafe: true,
      },
      {
        id: 'cx-meridian-guild',
        name: 'The Meridian Guild',
        category: 'faction',
        summary: 'Monopoly of state cartographers, optical engineers, and harbor magistrates controlling all sea charts.',
        details: 'Led by High Director Lord Cassian Bellweather, the Guild controls shipping insurance, lighthouse maintenance, and official civic calendars. Unauthorized sextant ownership carries a steep salt-tax, and forged soundings are tried behind sealed bronze doors.',
        tags: ['antagonist-faction', 'politics'],
        relatedIds: ['cx-vaelora', 'cx-vault'],
        color: '#9a342d',
        spellcheckSafe: true,
      },
      {
        id: 'cx-vault',
        name: 'Vault of Forgotten Soundings',
        category: 'location',
        summary: 'Subterranean cedar archive beneath the Observatory where redacted charts await destruction.',
        details: 'Ventilated by dry salt-flues to prevent mildew, the Vault holds over forty thousand rolled vellum tubes dating back to the Salt Riots. Archivist Mirembe Kalu alone possesses the amber spectacles needed to read erased prism-wax marginalia.',
        tags: ['archive', 'secret', 'act-1'],
        relatedIds: ['cx-meridian-guild'],
        color: '#6c4f9b',
        spellcheckSafe: true,
      },
      {
        id: 'cx-salt-riots',
        name: 'The Salt Riots',
        category: 'history',
        summary: 'Bloody uprising twenty-two years ago erased almost entirely from official public memory.',
        details: 'Triggered by monopolized grain tariffs and the sinking of the relief ship *Halcyon*’s sister vessel, the riots nearly burned the Observatory. Cassian justified the first wide-harbor dampening prism in the aftermath—creating the precedent for silent civic editing.',
        tags: ['backstory', 'history', 'canon'],
        relatedIds: ['cx-memory-tide', 'cx-meridian-guild'],
        era: '1872',
        color: '#8b3a62',
        spellcheckSafe: true,
      },
      {
        id: 'cx-halcyon',
        name: 'Halcyon',
        category: 'glossary',
        summary: 'Lantern-barque wrecked on an uncharted shelf; the disaster used to expel Seren from the Guild.',
        details: 'Carrying forty-two passengers and a sealed crate of southern lenses, the *Halcyon* vanished in glass-calm fog. Seren’s original chart warned of a shifting silt bank, yet the Guild’s court-copy showed open cobalt water.',
        tags: ['ship', 'mystery', 'glossary'],
        relatedIds: ['cx-salt-riots'],
        pronunciation: 'HAL-see-on',
        color: '#2e6a4f',
        spellcheckSafe: true,
      },
      {
        id: 'cx-lantern-hour',
        name: 'Lantern Hour',
        category: 'culture',
        summary: 'Evening chime when harbor bells ring nine times and every dockside shutter latches.',
        details: 'Ordinary Vaelorans treat Lantern Hour as superstition against “damp cough,” hanging bay leaves over thresholds. In truth, the Guild requires quiet streets while the Arch lenses discharge residual resonance.',
        tags: ['custom', 'daily-life'],
        relatedIds: ['cx-vaelora', 'cx-memory-tide'],
        color: '#b4692c',
        spellcheckSafe: true,
      },
    ],
    chapters: [
      {
        id: 'ch-01',
        partTitle: 'Part I · Slack Water',
        number: 1,
        title: 'The Copper Cylinder',
        subtitle: 'Lower Lantern Quay, Dawn',
        povCharacterId: 'char-seren',
        settingId: 'cx-vaelora',
        timelineLabel: 'Oct 12, 1894 · 05:40',
        targetWords: 3200,
        status: 'line_edit',
        tensionScore: 5,
        synopsis: 'Seren repairs a fisherman’s salt-ruined chart when the dawn memory-tide deposits a sealed copper tube containing a meridian drawing dated three years in the future—signed in her own hand.',
        notes: 'Check subtle US/UK spelling consistency (“harbor” vs “colour” slipped in intentionally for proofreading pass!).',
        characterIds: ['char-seren', 'char-mirembe'],
        codexIds: ['cx-vaelora', 'cx-glass-arch', 'cx-memory-tide', 'cx-halcyon'],
        updatedAt: '2026-12-15T19:20:00Z',
        assigneeId: 'tm-line',
        snapshots: [
          {
            id: 'snap-1a',
            timestamp: '2026-12-10T14:00:00Z',
            label: 'First Draft Complete',
            authorId: 'tm-author',
            wordCount: 512,
            content: 'Before the bell rang for dawn, Seren Caldera was already leaning over the quay table. She measured the coastline of Vaelora with brass dividers that had belonged to her father.',
          },
          {
            id: 'snap-1b',
            timestamp: '2026-12-14T10:15:00Z',
            label: 'Post Dev-Edit Sensory Pass',
            authorId: 'tm-dev',
            wordCount: 688,
            content: 'At dawn the tide brought glass, salt, and whatever the city refused to keep. Seren kept her nib poised above the parchment as the Great Glass Arch groaned overhead.',
          },
        ],
        content: `The harbor bell had not yet sounded Lantern Hour's release when the tide slid something brass against the lower steps of Vaelora's quay.

Seren Caldera heard it before she saw it—a hesitant, hollow knock beneath the creak of moored rigging. Above her loft window, the Great Glass Arch caught the first bruise of dawn, its rotating astrolabe rings spilling pale amber across the dark slate water. On mornings like this, when the memory-tide hung low and thick as steeped tea, even the oldest gulls refused to scream.

"Leave it," old Tam called softly from the landing below, coiling wet hemp slowly around his forearm. "Whatever floats back after a golden fog wants the person who threw it."

Seren set down her ruling pen carefully. A single drop of iron-gall ink trembled at the nib before she blotted it away. She stepped outside into the salt chill, wrapping her charcoal greatcoat tighter around her throat, where the little brass sextant clasp rested cold against her collar. The stone stairs were slick with kelp and the odd, luminous colour of cooling lamp-oil.

The cylinder was wedged between two granite pilings. It was sealed with crimson beeswax—Guild wax, stamped with nine concentric circles—and warmed faintly in her palm as though someone had held it inside a coat pocket only minutes before. She turned it once. Her thumb brushed across a razor-thin groove carved along the rim. That mark was not Guild insignia. It was hers, the small notch she filed into every sounding case after the wreck of the Halcyon.

"That is strange," she whispered to herself. Actually, she felt a sudden coldness spreading quickly through her ribs.

"Don't break the seal in the street," a quiet voice said.

Seren pivoted. Archivist Mirembe Kalu stood beneath the doorway of the rope-chandler's shed, silver-threaded braids catching the thin lantern glow, oxblood velvet cloak pulled neatly over her shoulders. She peered at Seren over the rims of her brass half-moon spectacles.

"You shouldn't be down on the quay," Seren said. "The Magistrates watch your steps."

"The Magistrates were given three crates of southern port last evening," Mirembe replied dryly. "A map does not preserve the truth, child. It decides which truths are permitted to survive. Open the tube inside."

Back beneath the drafty skylight, Seren cracked the crimson wax with her thumbnail. The scent that escaped smelled unmistakably of ozone, cedar dust, and rain over hot copper. Inside lay a tightly rolled rectangle of vellum—waterproof, untouched by salt, drawn with terrifyingly familiar slanted bearings.

A line ran straight across the center of Vaelora's bay, bisecting the lighthouse and ending beneath the foundation pier of the Great Glass Arch. Along the margin, cramped and urgent, ran a single date in her own unmistakably crooked handwriting: October 12, 1897.

Three years from morning.

"I didn't draw this," Seren said, though every nerve in her wrist recognized the exact slant of the seven. "Look at the latitude note. Someone marked the Ninth Meridian."

Mirembe did not blink. Very slowly, she reached into her sleeve and laid a heavy brass key beside the parchment. "The Ninth Meridian was struck from every ledger after the Salt Riots. You will need to walk through the Vault before noon, Seren—because Captain Henrik Voss has already been ordered to close the quay."`,
      },
      {
        id: 'ch-02',
        partTitle: 'Part I · Slack Water',
        number: 2,
        title: 'The Cedar Archive',
        subtitle: 'Below the Observatory',
        povCharacterId: 'char-seren',
        settingId: 'cx-vault',
        timelineLabel: 'Oct 12, 1894 · 09:15',
        targetWords: 3400,
        status: 'dev_edit',
        tensionScore: 7,
        synopsis: 'Seren slips into the Vault of Forgotten Soundings beneath the Observatory, discovers the unredacted Halcyon ledger, and barely avoids Captain Voss’s inspection patrol.',
        notes: 'Need to sharpen Voss’s hesitation when he glimpses the brother’s cufflink/stamp.',
        characterIds: ['char-seren', 'char-mirembe', 'char-voss'],
        codexIds: ['cx-vault', 'cx-meridian-guild', 'cx-salt-riots', 'cx-halcyon'],
        updatedAt: '2026-12-16T06:10:00Z',
        assigneeId: 'tm-dev',
        snapshots: [],
        content: `Beneath the polished flagstones of the Observatory, the air smelled permanently of resin, old linen, and secrets kept too long in the dark.

Seren counted sixty-two iron steps before the brass lantern above her shoulder found the cedar racks. Row upon row of scroll tubes rose toward the vaulted ceiling like organ pipes waiting for a gale to blow through them. She moved softly, hugging the damp shadow between aisles labeled North Reach and Outer Breakwater. Every tube bore a paper tag; every second tag had been crossed out twice with heavy obsidian ink.

When she reached the Halcyon shelf, her breath caught. The original ledger had been replaced by a thin dummy spine bound in identical calfskin. For one terrible heartbeat she thought the Magistrates had beaten her here. Then her fingers caught the faint bevel of a hidden hinge behind the brass nameplate.

The true sounding sheet slid out cleanly. On its margin, printed in faint silver mercury ink that only revealed itself under Mirembe's amber lens, stood a column of dates. Twelve consecutive winter days in 1891 had been lifted cleanly from the port manifest—and three ships erased alongside them, including a naval cutter registered under a familiar surname: Voss.

Boots struck the stairwell overhead.

"Open the lower grating," a voice commanded. Low, level, carrying the unhurried certainty of a man who trusted iron locks more than prayers. "The Director wants every Halcyon copy inventoried before tide-turn."

Seren slipped behind the cedar shelving and flattened her spine against the dry salt-flue. Through the lattice gap she saw Captain Henrik Voss pause at the table where the dust still lay disturbed around the calfskin dummy. His weathered hand hovered inches above the ledger. He did not summon the guards behind him. Slowly, he lifted the silver-ink note that had fluttered to the stone, read the cutter's name once, and watched his own thumb tremble against his missing glove button.

"Nothing here, Sergeant," Voss said aloud after a long beat. "Check the north stairwell. I will lock this vault myself."

When the footsteps retreated up the stone, Voss did not look toward the shadows. Yet before he turned the key, he laid the little strip of parchment squarely in the center of the lantern beam—facing the exact gap where Seren held her breath.

"Two minutes, Caldera," he murmured into the empty cedar hall. "And pray the water is kinder to you than the Guild."`,
      },
      {
        id: 'ch-03',
        partTitle: 'Part II · The Refraction',
        number: 3,
        title: 'Clocks of the Salt Market',
        subtitle: 'East Quay Rooftops',
        povCharacterId: 'char-tamsin',
        settingId: 'cx-vaelora',
        timelineLabel: 'Oct 13, 1894 · 21:05',
        targetWords: 3600,
        status: 'revision',
        tensionScore: 6,
        synopsis: 'Tamsin Rook decodes the miniature gear teeth inside the copper cylinder and uncovers an underground printing route beneath the spice press.',
        notes: 'Check pacing of roof chase — keep dialogue snappy and authentic to Tamsin’s horology lexicon.',
        characterIds: ['char-tamsin', 'char-seren'],
        codexIds: ['cx-vaelora', 'cx-lantern-hour', 'cx-memory-tide'],
        updatedAt: '2026-12-15T14:40:00Z',
        assigneeId: 'tm-author',
        snapshots: [],
        content: `If you listened closely enough above the East Quay, every broken timepiece in the republic eventually washed into Tamsin Rook's attic.

She clicked her brass jeweler's loupe down over her right eye and grinned at the copper cylinder spinning inside her vise. "Whoever machined this notch hated clockmakers," she announced, blowing copper filings cleanly off her knuckles. "Look at the pitch. Eleven teeth where any sane guildsman cuts twelve."

Seren leaned against the rain-spotted dormer window, keeping one eye on the slate rooftops across the Salt Market. Down below, the nine bronze strokes of Lantern Hour drifted up through the mist, shuttering tavern windows one by one until only the amber oil lamps of the harbor patrol remained lit.

"Can you open the second sleeve?" Seren asked.

"Please. You're talking to the woman who stole a pocket-watch off a Magistrate during his own sermon." Tamsin slipped a curved needle beneath the bezel. There was a crisp musical snap, followed by the soft whirr of an unwinding hairspring. From the hollow core tumbled a fingernail-sized disc of smoked quartz etched with seven tiny tide-marks.

Tamsin tilted it toward the lamp. Across the cracked plaster wall behind them, the shadow of Vaelora's Great Glass Arch sprang to life—except someone had drawn an extra ring beneath the waterline. A submerged bell chamber.

"Oh, brilliant," Tamsin whispered, her voice losing its bounce for the first time all evening. "That isn't a map of where the ships sank. It's a blueprint of the pump they use to raise the fog."`,
      },
      {
        id: 'ch-04',
        partTitle: 'Part II · The Refraction',
        number: 4,
        title: 'The Astrolabe Gala',
        subtitle: 'High Terrace Observatory',
        povCharacterId: 'char-seren',
        settingId: 'cx-glass-arch',
        timelineLabel: 'Oct 15, 1894 · 22:30',
        targetWords: 4100,
        status: 'drafting',
        tensionScore: 8,
        synopsis: 'Midpoint turn: Under cover of an optical exhibition, Seren confronts Lord Cassian Bellweather face to face and discovers the republic votes in favor of its own forgetting.',
        notes: 'Highlight Cassian’s quiet charisma so the ideological clash lands harder.',
        characterIds: ['char-seren', 'char-cassian', 'char-voss'],
        codexIds: ['cx-glass-arch', 'cx-meridian-guild', 'cx-salt-riots'],
        updatedAt: '2026-12-16T08:05:00Z',
        assigneeId: 'tm-author',
        snapshots: [],
        content: `High above the sleeping harbor, chandeliers of cut quartz threw diamond ripples across forty silk coats and twice as many polite lies.

Lord Cassian Bellweather did not look like a man who trimmed winters off calendars. He looked like a watchmaker admiring a remarkably obedient heart. As Seren stepped beside the marble railing overlooking the dark bay, he inclined his head with genuine warmth, the prism watch-fob glittering neatly against his obsidian waistcoat.

"I wondered whether you would wear charcoal to an evening gala, Miss Caldera," he said, offering two glasses of pale saffron wine. "Though I confess I am relieved you arrived before the meridian chime."

"You knew I opened the Halcyon ledger," Seren replied, keeping her hands visibly empty.

"I knew the moment Archivist Kalu ordered her tea an hour late." Cassian walked two paced steps toward the curved window overlooking the Arch. Below them, the city glowed peacefully—safe, unscarred, utterly quiet. "Tell me honestly, Seren. When the dockyards burned twenty-two years ago, how many orphans stayed awake screaming through winter? How many fathers drowned crossing the breakwater for vengeance?"

"They still paid for it," Seren said quietly. "You just moved the bill onto someone else's ledger."

"I balanced the ballast," he murmured, glancing down at his ivory-gloved left hand. "The council did not refuse the dampening lens. They begged for it. And tonight, when the blue tide peaks at midnight, the city will finally forget the name of every ship that never came home."`,
      },
      {
        id: 'ch-05',
        partTitle: 'Part III · Clear Glass',
        number: 5,
        title: 'When the Mercury Turns',
        subtitle: 'Harbor Stormfall',
        povCharacterId: 'char-voss',
        settingId: 'cx-glass-arch',
        timelineLabel: 'Oct 18, 1894 · 01:15',
        targetWords: 3800,
        status: 'outline',
        tensionScore: 9,
        synopsis: 'All Is Lost beat: Magistrates seize the Salt Market loft, Mirembe surrenders publicly to draw guards away, and Voss destroys his own commission warrant to free the launch.',
        notes: 'Expand storm sensory detail and keep Voss’s voice grounded.',
        characterIds: ['char-voss', 'char-mirembe', 'char-tamsin', 'char-cassian'],
        codexIds: ['cx-glass-arch', 'cx-memory-tide', 'cx-vault'],
        updatedAt: '2026-12-14T16:30:00Z',
        assigneeId: 'tm-dev',
        snapshots: [],
        content: `The equinox storm struck Vaelora without warning, driving golden foam clear over the upper mooring bollards.

Voss stood inside the watch-house doorway holding the court-martial warrant stamped in fresh Guild vermilion. Beside him, the harbor gauges rattled wildly in their brass casings. Mirembe's embroidered hem—the stolen coordinates stitched right into the oxblood velvet—lay folded safely inside his breast pocket.

"The lanterns are locked to nine degrees, sir," the junior clerk stammered. "The Arch won't stop turning."

Voss looked out across the churning black bay toward the little brass spark climbing the steel catwalk of the Great Glass Arch. "Then open the breakwater chain," he said evenly, "and log that I gave the order under my own name."`,
      },
      {
        id: 'ch-06',
        partTitle: 'Part III · Clear Glass',
        number: 6,
        title: 'Dawn on an Unedited Sea',
        subtitle: 'Apex of the Glass Arch',
        povCharacterId: 'char-seren',
        settingId: 'cx-vaelora',
        timelineLabel: 'Oct 18, 1894 · 05:50',
        targetWords: 3500,
        status: 'concept',
        tensionScore: 10,
        synopsis: 'Climax & Resolution: Seren inverts the master dampening prism during slack water; decades of golden fog lift in one blinding dawn, returning every lost name to the harbor bells.',
        notes: 'Mirror Opening Image of Chapter 1—same quay steps, brighter light, unsealed ink.',
        characterIds: ['char-seren', 'char-voss', 'char-cassian', 'char-tamsin', 'char-mirembe'],
        codexIds: ['cx-vaelora', 'cx-glass-arch', 'cx-memory-tide', 'cx-halcyon'],
        updatedAt: '2026-12-12T11:00:00Z',
        assigneeId: 'tm-author',
        snapshots: [],
        content: `Two hundred feet above the bay, the wind tasted cleanly of iron, rain, and things too stubborn to stay forgotten.

Seren braced her boot against the wet brass ring as Cassian reached for the locking lever. Below them, Vaelora held its breath beneath a canopy of amber fog. She pressed her compass hairpin straight into the fractured lens collar and threw her entire weight backward.

When the glass meridian finally cracked along its true line, the dawn did not break gently—it rang like a thousand harbor bells struck in unison.`,
      },
    ],
    storyBeats: createGlassMeridianBeats('save_the_cat', ['ch-01', 'ch-02', 'ch-03', 'ch-04', 'ch-05', 'ch-06']),
    plotThreads: [
      {
        id: 'pt-main',
        name: 'The Ninth Meridian Mystery',
        color: '#9a342d',
        type: 'main',
        description: 'Tracing the forged sounding chart from the copper cylinder to the submerged prism chamber.',
        cells: {
          'ch-01': 'Future-dated cylinder washes ashore with Seren’s own notch.',
          'ch-02': 'Original Halcyon ledger reveals 12 erased winter days.',
          'ch-03': 'Quartz disc maps the submerged fog-pump chamber.',
          'ch-04': 'Cassian confirms the Arch edits memory deliberately.',
          'ch-05': 'Mirembe’s hem coordinates delivered during storm.',
          'ch-06': 'Master prism inverted; meridian truth restored.',
        },
      },
      {
        id: 'pt-voss',
        name: 'Voss’s Fractured Loyalty',
        color: '#3b6d9c',
        type: 'character',
        description: 'A disciplined Tide-Warden discovering his own brother vanished in the blank logbook days.',
        cells: {
          'ch-02': 'Sees his surname in silver mercury ink; lets Seren escape.',
          'ch-04': 'Watches Cassian dismiss the missing cutter casually.',
          'ch-05': 'Tears up warrant; opens harbor chain-gates.',
          'ch-06': 'Helps anchor the catwalk cable against the gale.',
        },
      },
      {
        id: 'pt-theme',
        name: 'Truth vs. Mercy of Forgetting',
        color: '#a87528',
        type: 'theme',
        description: 'Does a city deserve painful honesty or engineered peace?',
        cells: {
          'ch-01': 'Theme stated by Mirembe on the quay.',
          'ch-03': 'Salt Market rumors hint at forgotten debts.',
          'ch-04': 'Philosophical peak—Cassian’s strongest defense.',
          'ch-06': 'Republic chooses unedited memory at dawn.',
        },
      },
    ],
    comments: [
      {
        id: 'cm-1',
        chapterId: 'ch-01',
        authorId: 'tm-dev',
        excerpt: 'The cylinder was wedged between two granite pilings.',
        body: 'Stunning opening image! Consider tightening Tam’s warning by one beat so the crimson wax reveal hits even faster inside page two.',
        category: 'developmental',
        severity: 'suggestion',
        status: 'open',
        createdAt: '2026-12-15T11:30:00Z',
        replies: [
          {
            id: 'rp-1',
            authorId: 'tm-author',
            body: 'Agreed—trimmed two dialogue beats and kept the eerie gull silence.',
            createdAt: '2026-12-15T13:05:00Z',
          },
        ],
      },
      {
        id: 'cm-2',
        chapterId: 'ch-01',
        authorId: 'tm-proof',
        excerpt: 'the odd, luminous colour of cooling lamp-oil.',
        body: 'House style check: Chapter 1 uses US spelling ("harbor", "center") everywhere else. Flagging "colour" → "color" for consistency.',
        category: 'proofread',
        severity: 'warning',
        status: 'open',
        createdAt: '2026-12-15T17:12:00Z',
        replies: [],
      },
      {
        id: 'cm-3',
        chapterId: 'ch-02',
        authorId: 'tm-line',
        excerpt: 'his own thumb tremble against his missing glove button.',
        body: 'Love this nonverbal tell! Cross-linking it to Voss’s Character Dossier voice notes so we reuse it cleanly in Chapter 4.',
        category: 'continuity',
        severity: 'info',
        status: 'resolved',
        createdAt: '2026-12-15T18:45:00Z',
        replies: [],
      },
      {
        id: 'cm-4',
        chapterId: 'ch-04',
        authorId: 'tm-art',
        excerpt: 'the prism watch-fob glittering neatly against his obsidian waistcoat.',
        body: 'Matches the painted portrait plate beautifully! Shall I prepare a half-page spot illustration of the prism fob for the Chapter 4 opener?',
        category: 'art',
        severity: 'suggestion',
        status: 'open',
        createdAt: '2026-12-16T07:20:00Z',
        replies: [],
      },
    ],
    suggestions: [
      {
        id: 'sg-1',
        chapterId: 'ch-01',
        authorId: 'tm-line',
        originalText: 'Actually, she felt a sudden coldness spreading quickly through her ribs.',
        suggestedText: 'Cold salt seemed to settle right behind her ribs.',
        rationale: 'Removes filler ("Actually", "felt") and trims the -ly adverb for tighter visceral rhythm.',
        category: 'line',
        status: 'pending',
        createdAt: '2026-12-15T15:00:00Z',
      },
      {
        id: 'sg-2',
        chapterId: 'ch-01',
        authorId: 'tm-proof',
        originalText: 'luminous colour of cooling lamp-oil',
        suggestedText: 'luminous color of cooling lamp-oil',
        rationale: 'Aligns British spelling variant to manuscript US house style (Chicago Manual).',
        category: 'proofread',
        status: 'pending',
        createdAt: '2026-12-15T17:15:00Z',
      },
      {
        id: 'sg-3',
        chapterId: 'ch-02',
        authorId: 'tm-dev',
        originalText: 'The original ledger had been replaced by a thin dummy spine',
        suggestedText: 'Someone had slipped a thin dummy spine into the ledger’s place',
        rationale: 'Switches passive construction to active tension, reinforcing the sense of an unseen rival.',
        category: 'line',
        status: 'pending',
        createdAt: '2026-12-16T05:50:00Z',
      },
    ],
    pipelineTasks: [
      { id: 'tk-1', title: 'Complete Chapter 6 full climax draft', description: 'Bring dawn confrontation on the Glass Arch from concept beat to 3,500-word draft.', stage: 'concept', priority: 'urgent', assigneeId: 'tm-author', chapterId: 'ch-06', dueDate: '2027-01-10', tags: ['manuscript', 'act-3'], linearIssueKey: 'OMN-110' },
      { id: 'tk-2', title: 'Expand Chapter 5 storm blocking', description: 'Chart break-water chain timing and Mirembe’s arrest sequence.', stage: 'outline', priority: 'high', assigneeId: 'tm-dev', chapterId: 'ch-05', dueDate: '2027-01-05', tags: ['pacing', 'continuity'] },
      { id: 'tk-3', title: 'Polish Act II Gala dialogue', description: 'Give Cassian one unforgettable pragmatic line before Seren leaves.', stage: 'drafting', priority: 'high', assigneeId: 'tm-author', chapterId: 'ch-04', dueDate: '2026-12-28', tags: ['dialogue', 'midpoint'] },
      { id: 'tk-4', title: 'Dev-edit memo on Halcyon timeline', description: 'Verify 1891 vs 1894 lunar cycle offsets against Codex rules.', stage: 'dev_edit', priority: 'medium', assigneeId: 'tm-dev', chapterId: 'ch-02', dueDate: '2026-12-22', tags: ['codex', 'continuity'], linearIssueKey: 'OMN-111' },
      { id: 'tk-5', title: 'Trim rooftop chase beats in Ch. 3', description: 'Sharpen transition from lantern bell to smoked-quartz reveal.', stage: 'revision', priority: 'medium', assigneeId: 'tm-author', chapterId: 'ch-03', dueDate: '2026-12-30', tags: ['pacing'] },
      { id: 'tk-6', title: 'Line edit & US/UK spelling pass Ch. 1', description: 'Resolve flagged colour/color drift and passive-voice suggestions.', stage: 'line_edit', priority: 'high', assigneeId: 'tm-line', chapterId: 'ch-01', dueDate: '2026-12-20', tags: ['copyedit', 'style-sheet'], linearIssueKey: 'OMN-112' },
      { id: 'tk-7', title: 'Commission chapter-head ornament plates', description: 'Vector brass astrolabe & compass rose dividers for Galley Typeset.', stage: 'typeset', priority: 'medium', assigneeId: 'tm-art', dueDate: '2027-01-18', tags: ['art-bible', 'interior'] },
      { id: 'tk-8', title: 'Finalize front-matter & ISBN registration', description: 'Lock Bowker ISBN-13, CIP block, BISAC codes, and jacket barcode.', stage: 'ready', priority: 'low', assigneeId: 'tm-pub', dueDate: '2027-02-01', tags: ['metadata', 'launch'], linearIssueKey: 'OMN-113' },
    ],
    velocity: [
      { date: 'Dec 10', words: 1240, goal: 1500 },
      { date: 'Dec 11', words: 1780, goal: 1500 },
      { date: 'Dec 12', words: 920, goal: 1500 },
      { date: 'Dec 13', words: 2150, goal: 1500 },
      { date: 'Dec 14', words: 1610, goal: 1500 },
      { date: 'Dec 15', words: 1890, goal: 1500 },
      { date: 'Dec 16', words: 1120, goal: 1500 },
    ],
    aiHistory: [
      {
        id: 'ai-seed-1',
        timestamp: '2026-12-15T18:10:00Z',
        provider: 'offline_smart',
        model: 'FOLIO Local Studio Analyzer',
        role: 'dev_editor',
        chapterId: 'ch-01',
        prompt: 'Audit opening hook tension and sensory anchoring in Chapter 1.',
        output: 'Strong sensory contrast (brass astrolabe light vs. golden fog). Consider trimming 14 filler words before the wax seal discovery to bring the inciting object 25% earlier on page one. Dialogue voice distinction between Seren (precise maritime nouns) and Mirembe (aphoristic rhythm) is crisp.',
        applied: true,
      },
    ],
    metadata: {
      title: 'The Glass Meridian',
      subtitle: 'A Novel of Tides, Ink, and Stolen Memory',
      seriesName: 'The Vaelora Chronicles',
      seriesVolume: 'Book I',
      authorName: 'Elena Vance',
      imprint: 'Meridian Press',
      coverUrl: STUDIO_ASSETS.cover,
      coverThemeColor: '#1b2b34',
      isbn13: '978-1-962480-41-3',
      isbn10: '1-962480-41-9',
      asin: 'B0DT9FOLIO1',
      lccn: '2026940118',
      bisacCodes: [
        'FIC009020 — Fiction / Fantasy / Historical',
        'FIC030000 — Fiction / Thrillers / Suspense',
        'FIC019000 — Fiction / Literary',
      ],
      keywords: ['clockwork harbor', 'stolen memory', 'cartography thriller', 'historical fantasy', 'found charts', 'literary suspense'],
      language: 'en-US',
      targetAudience: 'Adult Literary & Speculative Crossover (18+)',
      compTitles: ['The Shadow of the Wind × Piranesi', 'The City of Brass × Tinker Tailor Soldier Spy'],
      edition: 'First Trade Edition',
      copyrightYear: 2027,
      pubDate: '2027-04-14',
      rightsTerritory: 'World English (Audio & Translation Open)',
      logline: 'When a disgraced cartographer fishes a chart signed in her own future handwriting from a memory-erasing tide, she must partner with the naval warden who ruined her to expose the Guild stealing her city’s past.',
      backCoverBlurb: 'In the brass-arched harbor republic of Vaelora, the evening fog does more than blind the ships—it lifts away the memories the Meridian Guild deems too dangerous to keep.\n\nDisgraced cartographer Seren Caldera spends her exile mending salt-rotted fishing charts on Lower Lantern Quay. Until a sealed copper cylinder washes up at slack water, carrying a latitude line drawn in her own crooked hand—and dated three years in the future.\n\nTo trace who forged tomorrow’s map, Seren must slip beneath the Observatory with an iron-willed Tide-Warden mourning a vanished brother and a rooftop horologist who picks Guild locks for sport. At the heart of the Great Glass Arch waits High Director Cassian Bellweather, a man who insists a republic that cannot grieve can never burn.\n\nEvery city has a map. Only one dare remember what was erased from the margins.',
      authorBio: 'Elena Vance is a novelist and maritime archive researcher whose short fiction has appeared in *Meridian Quarterly* and *The Salt Review*. She collects brass dividers, outdated harbor soundings, and half-finished espresso cups.',
      queryLetter: 'Dear [Agent Name],\n\nI am seeking representation for THE GLASS MERIDIAN, a 85,000-word literary speculative thriller set in a clockwork-lit 19th-century coastal republic. It will appeal to readers drawn to the atmospheric mystery of Carlos Ruiz Zafón’s *The Shadow of the Wind* and the intricate wonder of Susanna Clarke’s *Piranesi*.\n\n[Logline & Act I pitch attached.]\n\nThank you for your time and consideration.\nWarmly,\nElena Vance',
      dedication: 'For every chart-maker who refused to erase the reef.',
      epigraph: '“We do not lose the sea all at once. First we lose the names of the shoals.” — Anonymous Quay Log, 1872',
      acknowledgments: 'Immense gratitude to Marcus Thorne, Priya Nair, Clara Lindqvist, Julian Okafor, Tomas Lind, and Nadia Al-Mansoor for shepherding every draft from wet ink to bound paper.',
      trimSize: '5.5x8.5',
      interiorFont: 'eb_garamond',
      interiorFontSize: 11,
      lineHeight: 1.55,
      dropCaps: true,
      runningHeaders: true,
      ornamentalBreaks: true,
      paperStock: 'cream',
      listPricePrint: 19.99,
      listPriceEbook: 6.99,
      listPriceAudio: 24.99,
      projectedPrintUnits: 6500,
      projectedEbookUnits: 14000,
      projectedAudioUnits: 3200,
      advanceAmount: 15000,
      royaltyRatePrint: 10,
      royaltyRateEbook: 70,
      royaltyRateAudio: 25,
      arcReviewers: [
        { id: 'arc-1', name: 'Hannah Osei', platform: 'Bookstagram', email: 'hannah@pages.example', status: 'reviewed', rating: 5, pullQuote: 'Lush, ticking suspense with oil-painted atmosphere on every page.' },
        { id: 'arc-2', name: 'David Kowalski', platform: 'Trade Press', email: 'dk@shelfwatch.example', status: 'reading' },
        { id: 'arc-3', name: 'Amara Patel', platform: 'NetGalley', email: 'amara.r@example.com', status: 'sent' },
        { id: 'arc-4', name: 'Soren Lind', platform: 'BookTok', email: 'sorenreads@example.com', status: 'invited' },
      ],
      checklist: [
        { id: 'chk-1', phase: 'Editorial', label: 'Complete Act III climax draft (Chapter 6)', done: false, ownerRole: 'author' },
        { id: 'chk-2', phase: 'Editorial', label: 'Sign off developmental edit structural memo', done: true, ownerRole: 'dev_editor' },
        { id: 'chk-3', phase: 'Editorial', label: 'Resolve all line-edit & spelling consistency flags', done: false, ownerRole: 'line_editor' },
        { id: 'chk-4', phase: 'Production', label: 'Lock interior trim size (5.5 × 8.5 in) & drop-cap CSS', done: true, ownerRole: 'typesetter' },
        { id: 'chk-5', phase: 'Production', label: 'Approve full-wrap jacket art & spine width calc', done: true, ownerRole: 'art_director' },
        { id: 'chk-6', phase: 'Production', label: 'Cold-eye proofread pass on bound galley proof', done: false, ownerRole: 'proofreader' },
        { id: 'chk-7', phase: 'Distribution', label: 'Register ISBN-13 barcode & Bowker metadata', done: true, ownerRole: 'publisher' },
        { id: 'chk-8', phase: 'Distribution', label: 'Validate EPUB3 zip structure & KDP/IngramSpark preflight', done: false, ownerRole: 'typesetter' },
        { id: 'chk-9', phase: 'Marketing', label: 'Ship 50 ARC digital galleys to NetGalley & reviewers', done: true, ownerRole: 'publisher' },
        { id: 'chk-10', phase: 'Marketing', label: 'Finalize back-cover blurb, comp titles & launch tour kit', done: false, ownerRole: 'author' },
      ],
    },
  },
];

export function countWords(text: string): number {
  if (!text || !text.trim()) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

const HONORIFICS = new Set(['captain', 'archivist', 'lord', 'lady', 'sir', 'dr', 'dr.', 'prof', 'prof.', 'king', 'queen', 'general', 'inspector']);

export function getCharacterDisplayName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length > 1 && HONORIFICS.has(parts[0].toLowerCase())) {
    return parts[1];
  }
  return parts[0] || fullName;
}
