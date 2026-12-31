import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCategoryRevision,
  createDefaultCategories,
  createDefaultLevels,
  dropRemovedGroups,
  exportLevelToJson,
  importCategoriesCatalog,
  importLevelFromJson,
  normalizeLevel
} from '../js/schema.js';
import { levelFingerprint } from '../js/cloudSync.js';

const FORMER_NAMES = {
  cat_parent_accessories: 'Accessories',
  cat_parent_hats_shoes: 'Hats & Shoes',
  cat_parent_land: 'Land',
  cat_noodle: 'Noodle',
  cat_clock: 'Clock',
  cat_beach_toys: 'Beach Toys'
};

const FORMER_PARENTS = {
  cat_dinosaurs: 'cat_parent_wildlife',
  cat_birds: 'cat_parent_wildlife',
  cat_lamps: 'cat_parent_home_decor',
  cat_maps: 'cat_parent_science',
  cat_bathroom: 'cat_parent_personal_care'
};

const group = (id, displayName) => ({ id, guid: '', displayName, parentId: null, itemSprites: [], spritePreviews: {} });

function formerCategories() {
  const categories = createDefaultCategories().map((c) => ({
    ...c,
    displayName: FORMER_NAMES[c.id] || c.displayName,
    parentId: FORMER_PARENTS[c.id] || c.parentId
  }));
  return [...categories, group('cat_parent_wildlife', 'Wildlife'), group('cat_parent_home_decor', 'Home Decor')];
}

const summary = (categories) => categories.map((c) => [c.id, c.displayName, c.parentId]);

test('category names are unique and only two tiers deep', () => {
  const categories = createDefaultCategories();
  const byId = new Map(categories.map((c) => [c.id, c]));
  assert.equal(new Set(categories.map((c) => c.displayName.toLowerCase())).size, categories.length);
  for (const c of categories) if (c.parentId) assert.equal(byId.get(c.parentId).parentId, null, c.displayName);
});

test('categories stored by an older version get the new names and parents', () => {
  const updated = dropRemovedGroups(applyCategoryRevision(formerCategories()), createDefaultLevels());
  assert.deepEqual(summary(updated), summary(createDefaultCategories()));
});

test('a removed group stays while a local level still has its box', () => {
  const [level] = createDefaultLevels();
  level.boxQueue[0].categoryId = 'cat_parent_wildlife';
  const ids = dropRemovedGroups(applyCategoryRevision(formerCategories()), [level]).map((c) => c.id);
  assert.ok(ids.includes('cat_parent_wildlife'));
  assert.ok(!ids.includes('cat_parent_home_decor'));
});

test('names and parents the user chose are kept', () => {
  const stored = formerCategories();
  stored.find((c) => c.id === 'cat_noodle').displayName = 'My noodles';
  stored.find((c) => c.id === 'cat_dinosaurs').parentId = 'cat_parent_pets';
  applyCategoryRevision(stored);
  assert.equal(stored.find((c) => c.id === 'cat_noodle').displayName, 'My noodles');
  assert.equal(stored.find((c) => c.id === 'cat_dinosaurs').parentId, 'cat_parent_pets');
});

test('level files with the former names still open on the same categories', () => {
  for (const level of createDefaultLevels()) {
    for (const format of ['embedded', 'normalized']) {
      const json = JSON.stringify(exportLevelToJson(level, formerCategories(), format));
      const result = importLevelFromJson(json, createDefaultCategories());
      assert.equal(result.categories.length, createDefaultCategories().length, level.levelName);
      assert.equal(levelFingerprint(normalizeLevel(result.level)), levelFingerprint(level), level.levelName);
      assert.deepEqual(summary(result.categories), summary(createDefaultCategories()), level.levelName);
    }
  }
});

test('a file with only the latest former name keeps the current group names', () => {
  const catalog = {
    categories: [
      { displayName: 'Accessories', parent: '', itemSprites: [] },
      { displayName: 'Hats', parent: 'Accessories', itemSprites: [] },
      { displayName: 'Beach Toys', parent: 'Playthings', itemSprites: [] },
      { displayName: 'Playthings', parent: '', itemSprites: [] }
    ]
  };
  const result = importCategoriesCatalog(catalog, createDefaultCategories());
  assert.deepEqual(result.createdNames, []);
  assert.deepEqual(summary(result.categories), summary(createDefaultCategories()));
});

test('a category catalog with the former names creates no duplicates', () => {
  const catalog = {
    categories: [
      { displayName: 'Hats & Shoes', parent: '', itemSprites: [] },
      { displayName: 'Accessories', parent: '', itemSprites: [] },
      { displayName: 'Hats', parent: 'Hats & Shoes', itemSprites: [] },
      { displayName: 'Glasses', parent: 'Accessories', itemSprites: [] }
    ]
  };
  const result = importCategoriesCatalog(catalog, createDefaultCategories());
  assert.deepEqual(result.createdNames, []);
  assert.deepEqual(summary(result.categories), summary(createDefaultCategories()));
});
