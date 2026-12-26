import type { SceneObject, SceneState } from '../types/scene';

export function duplicateSelectedObjects(
  objects: SceneObject[],
  selectedIds: string[],
  offsetX = 0.5,
): { nextObjects: SceneObject[]; newIds: string[] } {
  const idSet = new Set(selectedIds);
  const clones: SceneObject[] = [];
  const newIds: string[] = [];

  for (const obj of objects) {
    if (!idSet.has(obj.id)) continue;
    const newId = `${obj.kind}-${crypto.randomUUID().slice(0, 8)}`;
    newIds.push(newId);
    clones.push({
      ...structuredClone(obj),
      id: newId,
      name: `${obj.name} Copy`,
      locked: false,
      position: {
        ...obj.position,
        x: Math.round((obj.position.x + offsetX) * 100) / 100,
      },
    });
  }

  return {
    nextObjects: [...objects, ...clones],
    newIds,
  };
}

export function toggleObjectFlag(
  objects: SceneObject[],
  targetId: string,
  flag: 'visible' | 'locked',
): SceneObject[] {
  return objects.map((obj) => {
    if (obj.id !== targetId) return obj;
    if (flag === 'visible') {
      const current = obj.visible !== false;
      return { ...obj, visible: !current };
    }
    const current = Boolean(obj.locked);
    return { ...obj, locked: !current };
  });
}

export function groupSelectedObjects(
  scene: SceneState,
  selectedIds: string[],
  groupName?: string,
): SceneState {
  if (selectedIds.length < 2) return scene;
  const groupId = `grp-${crypto.randomUUID().slice(0, 8)}`;
  const idSet = new Set(selectedIds);
  const existingGroups = scene.groups ?? [];
  const name = groupName?.trim() || `Group ${existingGroups.length + 1}`;

  return {
    ...scene,
    groups: [...existingGroups, { id: groupId, name }],
    objects: scene.objects.map((obj) =>
      idSet.has(obj.id) ? { ...obj, groupId } : obj,
    ),
  };
}

export function ungroupSelectedObjects(
  scene: SceneState,
  selectedIds: string[],
): SceneState {
  const idSet = new Set(selectedIds);
  return {
    ...scene,
    objects: scene.objects.map((obj) =>
      idSet.has(obj.id) ? { ...obj, groupId: undefined } : obj,
    ),
  };
}

export function resetSelectedTransforms(
  objects: SceneObject[],
  selectedIds: string[],
): SceneObject[] {
  const idSet = new Set(selectedIds);
  return objects.map((obj) => {
    if (!idSet.has(obj.id) || obj.locked) return obj;
    return {
      ...obj,
      position: { x: 0, y: obj.kind === 'model' ? 0 : Math.round((obj.scale.y / 2) * 100) / 100, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    };
  });
}

export function centerSelectedOnFloor(
  objects: SceneObject[],
  selectedIds: string[],
): SceneObject[] {
  const idSet = new Set(selectedIds);
  return objects.map((obj) =>
    idSet.has(obj.id) && !obj.locked
      ? { ...obj, position: { ...obj.position, x: 0, z: 0 } }
      : obj,
  );
}

export function alignSelectedObjects(
  objects: SceneObject[],
  selectedIds: string[],
  axis: 'x' | 'z',
): SceneObject[] {
  if (selectedIds.length < 2) return objects;
  const anchor = objects.find((o) => o.id === selectedIds[0]);
  if (!anchor) return objects;
  const idSet = new Set(selectedIds);
  return objects.map((obj) =>
    idSet.has(obj.id) && !obj.locked
      ? { ...obj, position: { ...obj.position, [axis]: anchor.position[axis] } }
      : obj,
  );
}
