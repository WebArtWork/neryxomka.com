# VRoom on the website: what is ported and what is not

Source: the VRoom Unity app (IT-Kamianets/VRoom), state of 2026-12-21. The website shows and edits the same
Firestore projects in the shared 3D ITKP format (see VROOM-DEVELOPERS.md). Routes: `/property/:id/3d` (view)
and `/property/:id/3d/:editMode` with `walls`, `furniture`, `infra` or `finish`.

## Ported

| VRoom feature | On the site |
| --- | --- |
| Exterior contour, interior walls, doors, windows, room names, undo/redo, size limits | Walls tab, plan overlay and side panel |
| Wall ruler (distance to the nearest wall or corner while drawing) | Walls tab, interior-wall step |
| Furniture: Assetra catalog, Sims-style placement, wall snap, hanging, lifting, copies, rotation, delete | Furniture tab (catalog is the `assets` collection with `collection == 'vroom'`) |
| Utility networks: automatic layout by the plan and DBN/PUE rules, warnings, drag along walls, heights, gang sockets, add and delete, the ready 3A layout | Infrastructure tab |
| Finishes: 87 coverings for floor, walls and ceiling, per apartment, per room, per wall, pattern direction, room detection | Finish tab (a new fourth edit mode) |
| Walk mode (first person, wall collision, eye height) | "Прогулянка" button in view mode |
| 2D plan and 3D view, theme | Plan/3D switch, light and dark |
| Sharing, projects, primary project | Page-level, not part of VRoom |

## New on the site (not in VRoom yet)

- **Floors.** A building is a stack of floors; the editors work on one floor at a time. Floor selector, add,
  copy a floor upward, rename, delete, and a 3D choice of which floors to show. Stored in the shared document
  with `level` on every object (see "Floors" in VROOM-DEVELOPERS.md). VRoom itself must learn to read and
  write it, and must ignore `level > 0` until then.
- 360° photo tour (separate feature, `/property/:id/tour`).

## Not ported, on purpose

- AI chat and voice input (they run in the original app).
- Guided building of the 3A interior walls (a tutorial of the sample apartment).
- Interactive tutorial, manual book and coach bubbles of the Unity app.
- Windows installer, auto-update and Google device sign-in (Unity app only).

## Not ported yet

- Meta Quest / VR mode and VR hands.
- Opening and closing doors during the walk (doors are open gaps); walking on touch screens (drag looks around,
  there is no on-screen stick); walking between floors (no stairs in the format).
- The notice "furniture covers a socket" (needs furniture bounds in the infrastructure panel).
- Replacing a light model with the full-quality one when a project is opened on a computer
  (`VroomAssetraCatalog.forDevice` exists).
- Socket look picker on the canvas (the look is chosen in the panel).
- The hand-drawn cable routes of the 3A ready layout (the generated routes are used).
- Floor-level things VRoom may add later: stairs, a roof, a different wall height per floor in one shot.

## Known limits

- **Tour photos have public links.** Privacy covers the tour document. The panoramas are on the public CDN, so
  whoever has a photo's direct link can open it after the tour is made private or a viewer is removed. Closing
  this needs signed or proxied file links in the API.
- **Viewer lists are replaced as a whole.** The site reads the stored list right before it changes it, but two
  changes within the same moment can still overwrite each other. Closing this needs add and remove calls in the API.

## Before it works live

- **CORS for models and photos.** The GLB files of the catalog come from `cdn-it.webart.work`. The browser
  blocks them on any site that is not allowed there, so the CDN has to allow `https://neryxomka.com` (and
  `http://localhost:4210` for development). The same applies to the 360° tour photos.
- Firestore rules, the super account and the service keys: see the earlier setup notes.
