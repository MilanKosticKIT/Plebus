// The sections of the research book. Every research belongs to exactly one, so a new one
// cannot go missing from the book again (#47: the need buildings of 1.3 and 1.4 did).
import { TECHS, type TechId } from '../../shared/src/index.ts';

const ALL = Object.keys(TECHS) as TechId[];
const WORKSHOPS: TechId[] = ['sawmill', 'mine', 'smithy', 'papermill', 'brickworks', 'glassworks', 'windowworks'];

/** Library level first, then a research before the ones that need it. */
const byLevel = (techs: TechId[]) =>
  [...techs].sort((a, b) => TECHS[a].library - TECHS[b].library || (TECHS[b].requires === a ? -1 : TECHS[a].requires === b ? 1 : 0));

export const TECH_GROUPS: { title: string; techs: TechId[] }[] = [
  { title: 'Workshops', techs: WORKSHOPS },
  // Every other building: what the houses need from level 3 on (cider, cloth, furniture, books, services).
  { title: 'Needs', techs: byLevel(ALL.filter((t) => 'building' in TECHS[t].unlocks && !WORKSHOPS.includes(t))) },
  { title: 'Harbor', techs: byLevel(ALL.filter((t) => 'harbor' in TECHS[t].unlocks)) },
  { title: 'Caravan', techs: byLevel(ALL.filter((t) => 'caravan' in TECHS[t].unlocks)) },
  { title: 'Improvements', techs: ALL.filter((t) => 'improvement' in TECHS[t].unlocks) },
];
