/**
 * FireRed and LeafGreen obtainability, from PokéAPI, at catalog build time.
 *
 * A base form is listed for a version when that version can produce it
 * without a trade from outside the game:
 *
 * 1. PokéAPI encounters for versions `firered` and `leafgreen`. Wild
 *    encounters, static encounters, gifts, gift eggs, and NPC trades all
 *    count. The same encounter methods are how the other games treat a
 *    permanent gift or an in-game trade.
 * 2. Evolution from one of those, repeated until nothing new appears.
 *    A method counts when it existed by Generation 3 (its version group is
 *    generation 3 or earlier), the evolved species is Generation 1 or 2,
 *    and the trigger is level-up, a use-item, or a trade. Trade evolutions
 *    count, as they do for the other games, because a same-version link
 *    trade can evolve the Pokémon. That does not import the other
 *    version's exclusives: the pre-evolution has to be obtainable in the
 *    version being listed.
 *
 * Left off, on purpose:
 * - Event tickets and distributions. Navel Rock (Lugia, Ho-Oh), Birth
 *   Island (Deoxys), Faraway Island (Mew), and the Colosseum bonus disc
 *   (Celebi) are not permanent encounters.
 * - Altering Cave. Without a Mystery Gift the cave is only Zubat, and
 *   Zubat is obtainable elsewhere. The other Altering Cave spawns were
 *   event distributions and are not listed.
 * - A clock. FireRed and LeafGreen have none, so a method with a time of
 *   day does not count. Espeon and Umbreon are omitted. The Sun Stone is
 *   in Ruin Valley, so Bellossom is listed for the version that has Gloom.
 * - Later generations. Evolutions such as Magnezone, Sylveon, and the
 *   regional offshoots are recorded on newer version groups or with a
 *   region, and they are not possible in these games.
 * - Regional forms, gender forms, and other alternate forms. The encounter
 *   rows for these versions are base forms. Unown is the exception: the
 *   rows name the species, and every letter, including ! and ?, is in the
 *   Tanoby Chambers in both versions.
 */

const EXCLUDED_METHODS = new Set(["colosseum-bonus-disc-jpn"]);

const EVENT_LOCATIONS = new Set([
  "navel-rock",
  "birth-island",
  "faraway-island",
  "kanto-altering-cave",
]);

const ALLOWED_TRIGGERS = new Set(["level-up", "trade", "use-item"]);

const VERSION_IDENTIFIERS = {
  fr: ["firered", "fire-red"],
  lg: ["leafgreen", "leaf-green"],
};

export const FRLG_GAME_IDS = ["fr", "lg"];

function indexBy(rows, key) {
  const map = new Map();
  for (const row of rows ?? []) map.set(row[key], row);
  return map;
}

function blank(value) {
  return value == null || value === "" || value === "0";
}

function versionRow(versions, identifiers) {
  return (versions ?? []).find((row) => identifiers.includes(row.identifier)) ?? null;
}

export function frlgSlotAllowed(slot) {
  if (!slot) return false;
  if (slot.kind === "standard") return true;
  return slot.kind === "variant" && slot.speciesSlug === "unown";
}

export function frlgGamesFor(slot, bySpecies) {
  if (!bySpecies || !frlgSlotAllowed(slot)) return [];
  const games = bySpecies.get(Number(slot.nationalDex));
  if (!games) return [];
  return FRLG_GAME_IDS.filter((id) => games.has(id));
}

function methodAllowed(row, groupById, triggerById, speciesById) {
  const group = groupById.get(row.version_group_id);
  if (!group || Number(group.generation_id) > 3) return false;
  if (!ALLOWED_TRIGGERS.has(triggerById.get(row.evolution_trigger_id))) return false;
  if (!blank(row.region_id) || !blank(row.time_of_day)) return false;
  if (!blank(row.location_id) || !blank(row.known_move_id) || !blank(row.known_move_type_id)) return false;
  if (!blank(row.trade_species_id) || !blank(row.needs_overworld_rain) || !blank(row.turn_upside_down)) return false;
  const child = speciesById.get(row.evolved_species_id);
  if (!child || Number(child.generation_id) > 2 || Number(child.id) > 251) return false;
  return true;
}

/**
 * @returns {Map<number, Set<"fr" | "lg">>}
 */
export function buildFrlgAvailability({
  versions,
  versionGroups,
  pokemon,
  species,
  evolutions,
  evolutionTriggers,
  encounterMethods,
  encounterSlots,
  encounters,
  locationAreas,
  locations,
}) {
  const firered = versionRow(versions, VERSION_IDENTIFIERS.fr);
  const leafgreen = versionRow(versions, VERSION_IDENTIFIERS.lg);
  if (!firered || !leafgreen) {
    throw new Error("PokéAPI versions are missing firered and leafgreen");
  }

  const versionGame = new Map([
    [firered.id, "fr"],
    [leafgreen.id, "lg"],
  ]);
  const groupById = indexBy(versionGroups, "id");
  const triggerById = new Map((evolutionTriggers ?? []).map((row) => [row.id, row.identifier]));
  const methodById = new Map((encounterMethods ?? []).map((row) => [row.id, row.identifier]));
  const slotMethod = new Map((encounterSlots ?? []).map((row) => [row.id, methodById.get(row.encounter_method_id) ?? ""]));
  const areaById = indexBy(locationAreas, "id");
  const locationById = new Map((locations ?? []).map((row) => [row.id, row.identifier]));
  const pokemonById = indexBy(pokemon, "id");
  const speciesById = indexBy(species, "id");

  const children = new Map();
  for (const row of species ?? []) {
    if (!row.evolves_from_species_id) continue;
    const list = children.get(row.evolves_from_species_id) ?? [];
    list.push(row.id);
    children.set(row.evolves_from_species_id, list);
  }

  const evolutionRows = new Map();
  for (const row of evolutions ?? []) {
    const list = evolutionRows.get(row.evolved_species_id) ?? [];
    list.push(row);
    evolutionRows.set(row.evolved_species_id, list);
  }

  function canEvolve(speciesId) {
    return (evolutionRows.get(String(speciesId)) ?? []).some((row) => methodAllowed(row, groupById, triggerById, speciesById));
  }

  const bySpecies = new Map();
  function add(speciesId, game) {
    const id = Number(speciesId);
    const set = bySpecies.get(id) ?? new Set();
    set.add(game);
    bySpecies.set(id, set);
  }

  for (const row of encounters ?? []) {
    const game = versionGame.get(row.version_id);
    if (!game) continue;
    const method = slotMethod.get(row.encounter_slot_id);
    if (!method || EXCLUDED_METHODS.has(method)) continue;
    const area = areaById.get(row.location_area_id);
    const location = locationById.get(area?.location_id) ?? "";
    if (EVENT_LOCATIONS.has(location)) continue;
    const mon = pokemonById.get(row.pokemon_id);
    if (!mon) continue;
    add(mon.species_id, game);
  }

  for (const game of FRLG_GAME_IDS) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const [speciesId, games] of bySpecies) {
        if (!games.has(game)) continue;
        for (const child of children.get(String(speciesId)) ?? []) {
          if (bySpecies.get(Number(child))?.has(game)) continue;
          if (!canEvolve(child)) continue;
          add(child, game);
          changed = true;
        }
      }
    }
  }

  return bySpecies;
}
