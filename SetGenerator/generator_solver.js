"use strict";

const setupTargets = {
  young_witch: ["Bannkarte im Vorrat", [2, 3]],
  ferryman: ["Stapel neben dem Vorrat", [3, 4]],
  riverboat: ["Für Flussboot beiseite", [5], true],
  way_of_the_mouse: ["Für den Weg der Maus beiseite", [2, 3], true],
};
const requiresAssignment = new Set([...Object.keys(setupTargets), "druid", "black_market", "obelisk"]);
const has = (card, type) => card.types.includes(type);
const hasAttack = card => card.propertyAttack ?? has(card, "attack");
const costs = (card, values) => card.cost && !card.cost.potions && !card.cost.debt && values.includes(card.cost.coins);

function shuffled(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

function matching(cards, rule) {
  if (rule.distinct) return new Set(cards.filter(card => rule.ids.has(card.id)).map(card => card.expansion)).size;
  return cards.filter(card => rule.ids.has(card.id)).length;
}

function fits(cards, rules, attack = false) {
  return rules.every(rule => {
    if (rule.whenAttacked && !attack) return true;
    const count = matching(cards, rule);
    return count >= rule.min && count <= rule.max;
  });
}

function fitsPropertySources(main, landscapes, request) {
  const attack = [...main, ...landscapes].some(hasAttack);
  return request.rules.every(rule => {
    if (rule.whenAttacked && !attack) return true;
    const count = matching(main, rule) + (rule.property
      ? landscapes.filter(card => rule.landscapeIds.has(card.id)).length : 0);
    return count >= rule.min && count <= rule.max;
  });
}

function assignSetup(main, landscapes, request, random, tick) {
  const { extras, components, requireLoot, colonies, shelters } = request;
  const byType = type => components.filter(card => has(card, type));
  const order = items => random ? shuffled(items) : items;
  // Keep valid setup choices on a single reroll, with normal backtracking for conflicts.
  function setupOrder(items, source, role) {
    const previous = request.reroll?.assignments?.find(item => item.source === source && item.role === role);
    const options = order(items);
    if (!previous) return options;
    const ranks = new Map(previous.targets.map((id, index) => [id, index]));
    const rank = card => ranks.get(card.id) ?? ranks.size;
    return options.slice().sort((a, b) => rank(a) - rank(b));
  }
  const unused = extras.filter(card => !main.some(pile => pile.id === card.id));
  const tasks = [];
  const material = new Set();
  const componentGroups = new Set();
  let blackMarket;
  let hasAlly = false;
  let hasProphecy = false;
  let loot = [...main, ...landscapes].some(card => card.lootSource);

  function addCardTasks(card) {
    tick();
    if (card.id === "black_market") blackMarket = card;
    const target = setupTargets[card.id];
    if (target) {
      const [role, prices, action] = target;
      tasks.push({ card, role, exclusive: "extra", options: unused.filter(pile =>
        costs(pile, prices) && (!action || (has(pile, "action") && !has(pile, "duration")))) });
    }
    if (card.id === "obelisk" || has(card, "trait")) {
      const trait = has(card, "trait");
      tasks.push({ card, role: "Ziel im Vorrat", exclusive: trait ? "trait" : null,
        options: main.filter(pile => has(pile, "action") || (trait && has(pile, "treasure"))) });
    }
    if (card.id === "druid") {
      const boons = setupOrder(byType("boon"), card.id, "Drei Gaben beiseite").slice(0, 3);
      tasks.push({ card, role: "Drei Gaben beiseite", options: boons.length === 3 ? [boons] : [] });
    }
    if (!hasAlly && has(card, "liaison")) {
      tasks.push({ card: null, role: "Verbündeter", options: byType("ally") });
      hasAlly = true;
    }
    if (!hasProphecy && has(card, "omen")) {
      tasks.push({ card: null, role: "Prophezeiung", options: byType("prophecy") });
      hasProphecy = true;
    }
  }

  for (const card of [...main, ...landscapes]) addCardTasks(card);
  tasks.sort((a, b) => a.options.length - b.options.length);
  const taken = { extra: new Set(), trait: new Set() };
  const assignments = [];

  function assign(index) {
    tick();
    if (index === tasks.length) return !blackMarket || unused.some(card => !taken.extra.has(card.id));
    const task = tasks[index];
    const used = taken[task.exclusive];
    for (const option of setupOrder(task.options, task.card?.id, task.role)) {
      if (used?.has(option.id)) continue;
      used?.add(option.id);
      const targets = Array.isArray(option) ? option : [option];
      assignments.push({ source: task.card?.id, role: task.role, targets: targets.map(card => card.id) });
      const taskCount = tasks.length;
      const priorMarket = blackMarket;
      const priorAlly = hasAlly;
      const priorProphecy = hasProphecy;
      if (task.exclusive === "extra") addCardTasks(option);
      // A prophecy can introduce a second assignment of its own.
      if (option.id === "approaching_army") {
        tasks.push({ card: option, role: "Zusätzlicher Angriffsstapel im Vorrat", exclusive: "extra",
          options: unused.filter(card => has(card, "attack")) });
      }
      if (assign(index + 1)) return true;
      tasks.length = taskCount;
      blackMarket = priorMarket;
      hasAlly = priorAlly;
      hasProphecy = priorProphecy;
      assignments.pop();
      used?.delete(option.id);
    }
    return false;
  }

  if (!assign(0)) return null;
  const assigned = new Set(assignments.flatMap(item => item.targets));
  if (blackMarket) {
    const deck = setupOrder(unused.filter(card => !taken.extra.has(card.id)), blackMarket.id, "Schwarzmarkt-Deck").slice(0, 60);
    assignments.push({ source: blackMarket.id, role: "Schwarzmarkt-Deck", targets: deck.map(card => card.id) });
  }
  const allSetupCards = new Map([...extras, ...components].map(card => [card.id, card]));
  const setupCards = [...main, ...landscapes, ...extras.filter(card => assigned.has(card.id)),
    ...components.filter(card => assigned.has(card.id))];
  const visitedSetup = new Set();
  const landscapeIds = new Set(landscapes.map(card => card.id));
  for (const card of setupCards) {
    tick();
    if (visitedSetup.has(card.id)) continue;
    visitedSetup.add(card.id);
    if (card.lootSource) loot = true;
    if (card.cost?.potions) material.add("Tränke");
    if (card.cost?.debt || card.mechanics.includes("debt")) material.add("Schuldenmarker");
    if (has(card, "liaison")) material.add("Gefallen-Marker");
    if (has(card, "omen")) material.add("Sonnenmarker");
    if (has(card, "reserve")) material.add("Wirtshaustableau");
    if (has(card, "fate") && card.id !== "druid") componentGroups.add("boon");
    if (has(card, "doom")) componentGroups.add("hex");
    if (has(card, "looter")) componentGroups.add("ruins");
    const mechanics = [...card.mechanics, ...(card.pileMechanics ?? [])];
    if (mechanics.includes("horse")) componentGroups.add("horse");
    if (mechanics.includes("coffers")) material.add("Taler");
    if (mechanics.includes("villagers")) material.add("Dorfbewohner");
    if (mechanics.includes("vp") || ["aqueduct", "arena", "basilica", "baths", "battlefield", "colonnade",
        "defiled_shrine", "labyrinth"].includes(card.id)) material.add("Punktemarker");
    if (mechanics.includes("exile")) material.add("Exil Tableau");
    if (mechanics.includes("journey")) material.add("Reise-Marker");
    if (card.mechanics.includes("trade_route")) material.add("Handelsrouten-Tableau und Geldmarker");
    for (const id of card.related) {
      if (main.some(pile => pile.id === id) || landscapeIds.has(id)) continue;
      assigned.add(id);
      if (allSetupCards.has(id) && !visitedSetup.has(id)) setupCards.push(allSetupCards.get(id));
    }
  }
  if (requireLoot && ![...main, ...landscapes].some(card => card.lootSource)) return null;
  if (loot) componentGroups.add("loot");
  const orderForOptions = order(main);
  const withColonies = colonies === "always" || (colonies === "rules" && orderForOptions[0]?.expansion === "prosperity");
  const withShelters = shelters === "always" || (shelters === "rules" && orderForOptions[1]?.expansion === "dark_ages");
  if (withColonies) { assigned.add("platinum"); assigned.add("colony"); }
  if (withShelters) componentGroups.add("shelter");
  for (const type of componentGroups) for (const card of byType(type)) assigned.add(card.id);
  const needsSteamCheck = new Set();
  if (landscapes.length) needsSteamCheck.add("Landschaften");
  for (const assignment of assignments) {
    needsSteamCheck.add(assignment.role + (assignment.source ? " (" + assignment.source + ")" : ""));
  }
  if (withColonies || main.some(card => card.expansion === "prosperity")) needsSteamCheck.add("Platin und Kolonien");
  if (withShelters || main.some(card => card.expansion === "dark_ages")) needsSteamCheck.add("Unterschlüpfe");
  return {
    main: main.map(card => card.id), landscapes: [...landscapeIds], assignments,
    components: [...assigned], material: [...material], withColonies, withShelters,
    needsSteamCheck: [...needsSteamCheck],
    includeRelated: Boolean(request.includeRelated),
    ignoredRandomSources: request.includeRelated
      ? [...main, ...landscapes].filter(card => card.randomSetup).map(card => card.id) : [],
  };
}

function chooseLandscapes(main, request, random, tick) {
  const { landscapePool, landscapeRules, landscapeCount } = request;
  const fixed = landscapePool.filter(card => card.choice === "pinned");
  const available = landscapePool.filter(card => card.choice !== "pinned");
  const ordered = random ? shuffled(available) : available;
  const sizes = [];
  for (let size = Math.max(landscapeCount.min, fixed.length); size <= Math.min(landscapeCount.max, landscapePool.length); size++) sizes.push(size);
  const selected = [...fixed];

  function search(index, left) {
    tick();
    if (left > ordered.length - index) return null;
    for (const rule of landscapeRules) {
      const count = matching(selected, rule);
      if (count > rule.max || count + left < rule.min) return null;
    }
    if (!left) return fits(selected, landscapeRules) && fitsPropertySources(main, selected, request)
      ? assignSetup(main, selected, request, random, tick) : null;
    for (let next = index; next <= ordered.length - left; next++) {
      selected.push(ordered[next]);
      const result = search(next + 1, left - 1);
      selected.pop();
      if (result) return result;
    }
    return null;
  }

  for (const size of random ? shuffled(sizes) : sizes) {
    const result = search(0, size - fixed.length);
    if (result) return result;
  }
  return null;
}

const timedOut = Symbol("Zeitlimit");

function compileRules(rules) {
  return rules.map(rule => ({ ...rule, ids: new Set(rule.ids), landscapeIds: new Set(rule.landscapeIds ?? []) }));
}

// One slot is free. Check complete selections directly, without granting priority
// to the unchanged slots. Choosing a specific ID repeats exactly the same checks.
function scanRerolls(input, deadline, choices) {
  const { id, main, landscapes, replacement } = input.reroll;
  const pile = main.includes(id);
  const slot = (pile ? main : landscapes).indexOf(id);
  if (slot < 0 || main.length !== (input.kingdomSize ?? 10) ||
      landscapes.length < input.landscapeCount.min || landscapes.length > input.landscapeCount.max ||
      input.fixed.some(card => card.id === id || !main.includes(card.id)) ||
      input.landscapePool.some(card => card.choice === "pinned" && (card.id === id || !landscapes.includes(card.id)))) return null;

  const pilePool = new Map([...input.fixed, ...input.candidates].map(card => [card.id, card]));
  const landPool = new Map(input.landscapePool.map(card => [card.id, card]));
  if (main.some(value => value !== id && !pilePool.has(value)) ||
      landscapes.some(value => value !== id && !landPool.has(value))) return null;

  const selectedMain = main.map(value => pilePool.get(value));
  const selectedLand = landscapes.map(value => landPool.get(value));
  const target = pile ? selectedMain : selectedLand;
  const pool = pile ? input.candidates : input.landscapePool;
  const candidates = pool.filter(card => (replacement === undefined || card.id === replacement) &&
    !choices?.has(card.id) && !main.includes(card.id) && !landscapes.includes(card.id));
  if (!candidates.length) return null;
  const landRules = compileRules(input.landscapeRules);
  const request = { ...input, rules: compileRules(input.rules) };
  const tick = () => { if (Date.now() >= deadline) throw timedOut; };
  for (const card of choices ? candidates : shuffled(candidates)) {
    tick();
    target[slot] = card;
    if (!fits(selectedLand, landRules) || !fitsPropertySources(selectedMain, selectedLand, request)) continue;
    const result = assignSetup(selectedMain, selectedLand, request, !choices, tick);
    if (!result) continue;
    if (!choices) return result;
    choices.add(card.id);
  }
  return null;
}

function analyzeKingdom(input, onFound, deadline = Date.now() + 4800, sampleOnly = false) {
  if (input.reroll) {
    try {
      const result = scanRerolls(input, deadline);
      if (result) onFound(result);
      return { total: result ? null : 0n, result };
    } catch (error) {
      if (error !== timedOut) throw error;
      return { total: null, result: null };
    }
  }
  const request = { ...input, rules: compileRules(input.rules), landscapeRules: compileRules(input.landscapeRules) };
  const { fixed, candidates, rules } = request;
  const slots = (request.kingdomSize ?? 10) - fixed.length;
  const mainPool = [...fixed, ...candidates];
  const landscapeCapacities = new Map(rules.map(rule => [rule, rule.property ? Math.min(request.landscapeCount.max,
    request.landscapePool.filter(card => rule.landscapeIds.has(card.id)).length) : 0]));
  const landscapeCapacity = rule => landscapeCapacities.get(rule);
  if (slots < 0 || candidates.length < slots ||
      rules.some(rule => !rule.whenAttacked && rule.min > matching(mainPool, rule) + landscapeCapacity(rule)) ||
      request.landscapeCount.min > request.landscapePool.length ||
      request.landscapeRules.some(rule => rule.min > matching(request.landscapePool, rule))) {
    return { total: 0n, result: null };
  }
  let steps = 0;
  function tick() {
    if ((++steps & 127) === 0 && Date.now() >= deadline) throw timedOut;
  }
  const coupled = request.requireLoot || (request.landscapeCount.max > 0 && request.landscapePool.length > 0) ||
    mainPool.some(card => requiresAssignment.has(card.id) || has(card, "liaison") || has(card, "omen"));
  let sample = null;
  let drawExact;
  try {
    const order = shuffled(candidates);
    const chosen = [...fixed];
    const remaining = Array.from({ length: order.length + 1 }, () => []);
    for (let index = order.length - 1; index >= 0; index--) {
      remaining[index] = rules.map((rule, n) => (remaining[index + 1][n] ?? 0) + Number(rule.ids.has(order[index].id)));
    }
    function possible(index, left, counts, attack) {
      if (left > order.length - index) return false;
      return rules.every((rule, n) => {
        if (rule.whenAttacked && !attack) return true;
        const matchingLeft = remaining[index][n] ?? 0;
        const room = Math.min(left, matchingLeft);
        const forced = rule.distinct ? 0 : Math.max(0, left - (order.length - index - matchingLeft));
        return counts[n] + forced <= rule.max && counts[n] + room + landscapeCapacity(rule) >= rule.min;
      });
    }
    const seedCounts = rules.map(rule => matching(fixed, rule));
    const seedAttack = fixed.some(hasAttack);
    const update = (card, counts) => rules.map((rule, n) =>
      counts[n] + Number(rule.ids.has(card.id) && (!rule.distinct ||
        !chosen.some(other => other.expansion === card.expansion && rule.ids.has(other.id)))));
    const memo = new Map();
    function count(index, left, counts, attack) {
      tick();
      if (!possible(index, left, counts, attack)) return 0n;
      if (!left) return 1n;
      // Distinct expansion quotas depend on the already represented expansions.
      const mask = rules.some(rule => rule.distinct)
        ? [...new Set(chosen.map(card => card.expansion))].sort().join("/") : "";
      const key = [index, left, Number(attack), ...counts, mask].join(",");
      if (memo.has(key)) return memo.get(key);
      const card = order[index];
      const next = update(card, counts);
      chosen.push(card);
      const withCard = count(index + 1, left - 1, next, attack || hasAttack(card));
      chosen.pop();
      const total = withCard + count(index + 1, left, counts, attack);
      if (memo.size >= 250000) throw timedOut;
      memo.set(key, total);
      return total;
    }

    function randomRank(total) {
      const bits = total.toString(2).length;
      let rank;
      do {
        rank = 0n;
        for (let left = bits; left > 0; left -= 26) {
          const size = Math.min(26, left);
          rank = (rank << BigInt(size)) + BigInt(Math.floor(Math.random() * 2 ** size));
        }
      } while (rank >= total);
      return rank;
    }

    function enumerate(index, left, counts, attack, visit) {
      tick();
      if (!possible(index, left, counts, attack)) return false;
      if (!left) return visit(chosen);
      for (let next = index; next <= order.length - left; next++) {
        if (!possible(next, left, counts, attack)) continue;
        const card = order[next];
        const after = update(card, counts);
        chosen.push(card);
        const stop = enumerate(next + 1, left - 1, after, attack || hasAttack(card), visit);
        chosen.pop();
        if (stop) return true;
      }
      return false;
    }

    const visits = visit => enumerate(0, slots, seedCounts, seedAttack, visit);
    visits(main => {
      sample = chooseLandscapes(main, request, true, tick);
      if (!sample) return false;
      onFound(sample);
      return true;
    });
    if (!sample) return { total: 0n, result: null };
    if (sampleOnly) return { total: null, result: sample };

    if (coupled) {
      let total = 0n;
      let selected;
      visits(main => {
        const setup = chooseLandscapes(main, request, false, tick);
        if (setup) {
          total++;
          if (randomRank(total) === 0n) selected = [...main];
        }
        return false;
      });
      return { total, result: chooseLandscapes(selected, request, true, tick) };
    }

    const total = count(0, slots, seedCounts, seedAttack);
    drawExact = (drawDeadline = Date.now() + 4800) => {
      deadline = drawDeadline;
      let rank = randomRank(total);
      let left = slots;
      let counts = seedCounts;
      let attack = seedAttack;
      chosen.length = fixed.length;
      for (let index = 0; left; index++) {
        const card = order[index];
        const next = update(card, counts);
        const nextAttack = attack || hasAttack(card);
        chosen.push(card);
        const completions = count(index + 1, left - 1, next, nextAttack);
        if (rank < completions) {
          left--;
          counts = next;
          attack = nextAttack;
        } else {
          chosen.pop();
          rank -= completions;
        }
      }
      const result = chooseLandscapes(chosen, request, true, tick);
      chosen.length = fixed.length;
      return result;
    };
    return { total, result: drawExact(deadline), drawExact };
  } catch (error) {
    if (error !== timedOut) throw error;
    return { total: null, result: sample };
  }
}

// Probability of each unordered set under sequential weighted sampling without
// replacement. Memoized subset probabilities sum all possible draw orders.
function expansionCombinationProbabilities(optional, count, weights, deadline = Date.now() + 4800) {
  let steps = 0;
  const tick = () => {
    if ((steps++ & 127) === 0 && Date.now() >= deadline) throw timedOut;
  };
  tick();
  const entries = optional.map(id => {
    const weight = weights?.[id] ?? 1;
    if (!Number.isFinite(weight) || weight < 0) throw new Error("Invalid expansion lottery weight.");
    return { id, weight };
  }).filter(entry => entry.weight > 0);
  if (count < 0 || count > entries.length) return [];
  if (!count) return [{ ids: [], probability: 1 }];
  if (count === entries.length) return [{ ids: entries.map(entry => entry.id), probability: 1 }];
  const totalWeight = entries.reduce((sum, entry) => sum + entry.weight, 0);
  const memo = new Map([["", 1]]);
  function probability(indices, sum) {
    tick();
    const key = indices.join(",");
    if (memo.has(key)) return memo.get(key);
    let value = 0;
    for (let i = 0; i < indices.length; i++) {
      const weight = entries[indices[i]].weight;
      const prior = indices.slice(0, i).concat(indices.slice(i + 1));
      value += probability(prior, sum - weight) * weight / (totalWeight - sum + weight);
    }
    memo.set(key, value);
    return value;
  }
  const combinations = [], indices = [];
  function collect(start, left, sum) {
    tick();
    if (!left) {
      combinations.push({ ids: indices.map(index => entries[index].id), probability: probability(indices, sum) });
      return;
    }
    for (let i = start; i <= entries.length - left; i++) {
      indices.push(i);
      collect(i + 1, left - 1, sum + entries[i].weight);
      indices.pop();
    }
  }
  collect(0, count, 0);
  return combinations;
}

function weightedExpansionOrder(combinations, deadline = Date.now() + 4800) {
  let steps = 0;
  const tick = () => {
    if ((steps++ & 127) === 0 && Date.now() >= deadline) throw timedOut;
  };
  // Independent exponential clocks produce a weighted permutation. Removing
  // impossible sets preserves the relative probability of all feasible sets.
  const ranked = combinations.map(entry => {
    tick();
    return { ids: entry.ids, rank: -Math.log1p(-Math.random()) / entry.probability };
  });
  ranked.sort((a, b) => { tick(); return a.rank - b.rank; });
  return ranked.map(entry => entry.ids);
}

function* expansionTrials(request, deadline, listing = false) {
  const { always, required, optional, count, autoLandscapes, weights } = request.expansionLottery;
  const remaining = count - required.length;
  if (remaining < 0 || remaining > optional.length) return;
  let ordered;
  if (!listing && weights !== undefined) {
    ordered = weightedExpansionOrder(expansionCombinationProbabilities(optional, remaining, weights, deadline), deadline);
  } else {
    // When listing, positive weights affect probabilities but not membership.
    const eligible = optional.filter(id => (weights?.[id] ?? 1) > 0);
    const combinations = [], extra = [];
    let steps = 0;
    function collect(index, left) {
      if ((steps++ & 127) === 0 && Date.now() >= deadline) throw timedOut;
      if (!left) { combinations.push([...extra]); return; }
      for (let next = index; next <= eligible.length - left; next++) {
        extra.push(eligible[next]);
        collect(next + 1, left - 1);
        extra.pop();
      }
    }
    collect(0, remaining);
    ordered = listing ? combinations : shuffled(combinations);
  }
  const inherited = new Set(autoLandscapes);
  for (const picked of ordered) {
    if (Date.now() >= deadline) throw timedOut;
    const randomExpansions = [...required, ...picked];
    const selected = new Set([...always, ...randomExpansions]);
    const inPool = card => selected.has(card.expansion);
    const fixedIds = new Set(request.fixed.map(card => card.id));
    const pinned = card => request.pinnedPriority && (card.choice === "pinned" || fixedIds.has(card.id));
    const trial = {
      ...request,
      rules: request.rules.flatMap(rule => {
        if (!rule.conditionalExpansion || selected.has(rule.conditionalExpansion)) return [rule];
        if (!request.pinnedPriority) return [];
        const ids = new Set(rule.ids);
        return [{ ...rule, min: 0, max: request.fixed.filter(card => ids.has(card.id)).length }];
      }),
      candidates: request.candidates.filter(inPool),
      extras: request.extras.filter(card => inPool(card) || pinned(card)),
      landscapePool: request.landscapePool.filter(card => pinned(card) || !inherited.has(card.expansion) || inPool(card)),
    };
    yield { trial, randomExpansions };
  }
}

function analyzeExpansionLottery(request, onFound, deadline = Date.now() + 4800) {
  try {
    for (const { trial, randomExpansions } of expansionTrials(request, deadline)) {
      const addExpansions = result => ({ ...result, randomExpansions });
      const outcome = analyzeKingdom(trial, result => onFound(addExpansions(result)), deadline, true);
      if (outcome.result) return { total: null, result: addExpansions(outcome.result) };
      if (outcome.total === null) return outcome;
    }
    return { total: 0n, result: null };
  } catch (error) {
    if (error !== timedOut) throw error;
    return { total: null, result: null };
  }
}

function listReplacements(request, deadline = Date.now() + 4000) {
  const ids = new Set();
  try {
    if (request.expansionLottery) {
      for (const { trial } of expansionTrials(request, deadline, true)) scanRerolls(trial, deadline, ids);
    } else {
      scanRerolls(request, deadline, ids);
    }
    return { ids: [...ids], complete: true };
  } catch (error) {
    if (error !== timedOut) throw error;
    return { ids: [...ids], complete: false };
  }
}

let nextExactDraw;
if (typeof self !== "undefined") self.onmessage = ({ data }) => {
  try {
    if (data.type === "choices") {
      self.postMessage({ type: "choices", ...listReplacements(data.request) });
      return;
    }
    if (data.type === "draw" && nextExactDraw) {
      self.postMessage({ type: "draw", result: nextExactDraw() });
      return;
    }
    const analyze = data.request.expansionLottery ? analyzeExpansionLottery : analyzeKingdom;
    const result = analyze(data.request, sample => self.postMessage({ type: "found", result: sample }));
    nextExactDraw = result.drawExact;
    self.postMessage({ type: "done", total: result.total?.toString() ?? null,
      result: result.result, reusable: Boolean(nextExactDraw) });
  } catch (error) {
    self.postMessage({ type: "error", message: error === timedOut ? "Zeitlimit erreicht." : error.message });
  }
};

