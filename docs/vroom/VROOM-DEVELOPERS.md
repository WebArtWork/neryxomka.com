# VRoom projects in Firestore

A guide for the VRoom developers. It is self-contained: everything needed to make VRoom read and write
the shared project format is in this file.

## Why

VRoom projects can now also be opened and edited in a web editor (Three.js with the 3D ITKP packages).
For that, VRoom and the web editor keep **the same project data in Firestore** of the Firebase project
`vroom-8ef42`, in the **3D ITKP scene format**. Today VRoom keeps the room data only in
`apartment_projects.json` on the PC, and Firestore holds only the project names
(`users/{uid}/progress/projects`). This guide describes what the VRoom app has to change.

What changes for VRoom, in short:

1. Save every project to `vroom_projects/{projectId}` (section 2), as a scene document (section 3).
2. List a player's projects from Firestore instead of the local file.
3. Save with a revision check, because a project may also change in the web editor.
4. Merge the new rules into the project's rules, and create the super account (sections 5 and 6).

## 1. Collections

| Path | Written by | What it is |
| --- | --- | --- |
| `vroom_projects/{projectId}` | VRoom, web editor | one apartment (section 2) |
| `vroom_config/access` | by hand, in the console | `{ superUids: string[] }`: the super accounts (section 6) |
| `users/{uid}/progress/projects` | VRoom (old builds) | the old project list; keep it updated while old builds are in use, then drop it |

VRoom never changes the `listingId` and `access` fields of a project: only the web editor's backend writes
them.

## 2. The project document

```jsonc
// vroom_projects/{projectId}
{
  "name": "Квартира 3А",
  "ownerUid": "<Firebase uid of the creator>",  // a VRoom player, or "web-<id>" for a web editor user
  "listingId": null,                            // set by the web editor's backend; VRoom keeps it
  "access": null,                               // the same: who may open it on the web (section 4)
  "scene": { /* 3D ITKP scene document, section 3 */ },
  "revision": 12,                               // +1 on every save
  "createdAt": 1766140000000,                   // ms since 1970-01-01 UTC
  "updatedAt": 1766143000000,
  "updatedBy": "<uid of the last writer>",
  "app": "vroom"                                // "vroom" or "web": which app wrote the last version
}
```

- The project id is the Firestore document id (`Document()` without an id makes one). Use the same id
  as `scene.sceneId`.
- **Listing a player's projects:** `whereEqualTo("ownerUid", uid)`, newest first by `updatedAt`. The
  console may ask for a composite index (`ownerUid` + `updatedAt`) the first time: create it.
- **Saving:** in a transaction. Read `revision`, and write only if it is still the revision the project
  had when it was opened. If it changed, the other app saved in between: reload the project, or ask the
  player which version to keep. Write `revision + 1`, `updatedAt`, `updatedBy` and `app: "vroom"`.
- **While a project is open,** listen to its document (snapshot listener), or at least read it again right
  before saving: its web owner may edit the project in the web editor at the same time.
- Firestore stores no nested arrays and no `NaN` or infinity. The scene format has neither, but check
  numbers with `float.IsFinite` before writing.
- Keep the local file as an offline cache if you like, but Firestore is the source of truth.

## 3. The scene: 3D ITKP 1.1.0, plus the VRoom fields

`scene` is a valid **3d-scene-schema 1.1.0** document, so any ITKP viewer can show it. On top of that,
every object carries the VRoom editor fields in `metadata.properties.vroom`, **exactly as the C# classes
keep them**: same field names, same plan space, same units. Those fields are the source of truth. Both
apps rebuild a project only from them, and ignore everything else.

### Root of the document

```jsonc
{
  "schemaVersion": "1.1.0",
  "sceneId": "<projectId>",
  "createdAt": "2026-12-19T10:00:00.000Z",   // ISO 8601, UTC
  "updatedAt": "2026-12-19T10:30:00.000Z",
  "units": "meters",
  "coordinateSystem": "right-handed-y-up",
  "origin": { "position": { "x": 0, "y": 0, "z": 0 }, "rotation": { "x": 0, "y": 0, "z": 0, "w": 1 } },
  "metadata": { "tags": ["vroom"], "properties": { "vroom": { "format": 1 } } },
  "objects": [ /* below */ ]
}
```

### Objects

Every object has `id`, `name`, `type`, `transform` (`position`, `rotation` as a quaternion) and
`metadata`. `parentId` is `"vroom-apartment"` for everything except the apartment itself and the openings
(an opening's parent is its wall). `metadata.properties.vroom.part` tells what the object is.

| id | type | name | `metadata.properties.vroom` (C# source) |
| --- | --- | --- | --- |
| `vroom-apartment` | `GROUP` | project name | `{ format: 1, floors, closed, ox, oz, h0, infraMode, infraSig, infraManual, finFloor, finWall, finCeiling, finTurn, coachSeen, floorName }` (from `Project`; `floors` is the number of floors, 1 when the building has one) |
| `wall-{i}` | `WALL_FACE` | `Wall {i+1}` | `{ part: "exterior", index, width, height, angle }` (`Wall`, chain order) |
| `inner-{i}` | `WALL_FACE` | `Interior wall {i+1}` | `{ part: "inner", index, x1, z1, x2, z2, height, thickness }` (`Inner`) |
| `{wallId}-op-{k}` | `DOOR_FRAME` or `WINDOW_FRAME` | `Door` / `Window` | `{ part: "opening", index, pos, width, sill, height, window, closed, hingeEnd, swingBack }` (`Opening`) |
| `room-{i}` | `ROOM` | room name | `{ part: "room", index, x, z, name }` (`RoomLabel`) |
| `piece-{i}` | `PROP` | piece title | `{ part: "piece", index, title, url, x, y, z, angle }` (`Piece`); also `"asset": url` |
| `infra-{id}` | `MARKER` | item kind | `{ part: "infra", id, net, kind, x, z, h, nx, nz, w, gang }` (`InfraItem`) |
| `finish-room-{i}` | `MARKER` | `Finish` | `{ part: "finroom", index, x, z, floor, wall, ceiling, turn }` (`RoomFinish`: the covering ids of the room that contains the point x, z) |
| `finish-wall-{i}` | `MARKER` | `Finish` | `{ part: "finwall", index, x, z, nx, nz, id }` (`WallFinish`: one wall side with a covering of its own) |
| `floor-{n}` | `GROUP` | floor name | `{ part: "floor", index: n, ...the floor-wide fields of the root }` (floors 1 and up only, see "Floors") |
| `floor` | `FLOOR` | `Floor` | none: derived from the walls, tag `vroom:derived`, readers skip it |

`index` is the position of the item in its C# list. Tags (only for other viewers, readers may ignore
them): `vroom:apartment`, `vroom:wall` with `exterior` or `interior`, `vroom:opening`, `vroom:room`,
`vroom:piece` with `assetra`, `vroom:infra` with `net:<network>` and `kind:<kind>`, where the networks are
`electrical`, `water`, `heating-ventilation`, `gas`, `low-voltage` for `net` 0 to 4.

### Floors

A project can be a building with several floors. Every floor is a complete `Project` of its own (walls,
interior walls, openings, rooms, furniture, networks, finishes), and the floors are stacked from the ground
floor up.

- **Floor 0 (the ground floor) is stored exactly as before floors existed**: ids `wall-0`, `inner-1`,
  `room-0`, the floor-wide fields on `vroom-apartment`. A reader that knows nothing about floors reads
  floor 0 correctly, provided it follows the rule below.
- **Floor n >= 1** has a `GROUP` object `floor-{n}` (parent `vroom-apartment`) whose `transform.position.y`
  is the floor's elevation, and whose `vroom` fields are `{ part: "floor", index: n }` plus the same
  floor-wide fields as the root (`closed`, `ox`, `oz`, `h0`, `infraMode`, `infraSig`, `infraManual`,
  `finFloor`, `finWall`, `finCeiling`, `finTurn`, `coachSeen`) and `floorName`. Its objects have the ids of
  floor 0 with the prefix `f{n}-` (`f1-wall-0`, `f1-room-0`, `f1-infra-3`, `f1-finish-room-0`...) and
  `parentId` `floor-{n}`. Their positions are relative to that group, so a plan point (x, y, z) is
  written as (x, y, -z) exactly as on floor 0, with y measured from the floor's own ground.
- **Every `vroom` field set of an object on a floor n >= 1 carries `level: n`.** Objects of floor 0 have no
  `level` (it means 0).
- **The elevation of floor n** is the sum, over the floors below it, of (the tallest wall of that floor,
  or 2.7 when it has no walls) + 0.2 (the slab). Each floor keeps its own plan: `ox`, `oz`, `h0` and the
  contour are per floor, and walls of different floors are independent.
- **Rule for readers**: a reader without floor support must ignore every object whose `vroom.level` is
  greater than 0. A reader with floor support groups the objects by `level` and builds one `Project` per
  floor, sorted by `level`.
- `floorName` is the floor's display name (for example "Перший поверх"); empty on a single-floor project.

In C# the simplest way is `List<Project> floors` on a `Building` wrapper, with the editor working on
`floors[current]`, so every existing editing method stays as it is.

### Reading a scene back into a `Project`

1. Take the `vroom-apartment` object: `name` is the project name, its `vroom` fields give `closed`, `ox`,
   `oz`, `h0`, `infraMode`, `infraSig`, `infraManual`, `finFloor`, `finWall`, `finCeiling`, `finTurn`,
   `coachSeen`. If `floors` is greater than 1, read the other floors as described in "Floors".
2. Exterior walls: objects with `part == "exterior"`, sorted by `index`. Interior walls: `part == "inner"`,
   sorted by `index`.
3. Openings: `part == "opening"`, grouped by `parentId` (the wall's `id`), sorted by `index`.
4. Rooms and pieces: `part == "room"` / `"piece"`, sorted by `index`. Infra items: `part == "infra"`,
   sorted by `id`. Finishes: `part == "finroom"` / `"finwall"`, sorted by `index`.
5. Skip objects without `metadata.properties.vroom` (the floor, or objects another tool added).
6. A missing number takes the C# default: wall height 2.7, angle 90, interior thickness 0.12, door width
   0.9 and height 2.1, everything else 0 or false.

### Coordinates

The `vroom` fields stay in **VRoom plan space**: Unity's left-handed axes, x and z on the ground, y up,
metres. The C# code reads them as they are.

`transform` and `boundary` are in the **ITKP space**: right-handed, Y up, metres, and an object faces
its local -Z. To go from a plan point to the ITKP space, flip Z: **plan `(x, y, z)` is ITKP
`(x, y, -z)`**. A turn about Y by `θ` radians is the quaternion `(0, sin(θ/2), 0, cos(θ/2))`.

| Object | `position` | rotation about Y (θ) | `boundary` (local x, y) |
| --- | --- | --- | --- |
| exterior wall `i` | its start corner `(px, 0, -pz)` | its heading in radians (below) | `(0,0) (L,0) (L,height) (0,height)`, L = wall length |
| interior wall | `(x1, 0, -z1)` | `atan2(z2 - z1, x2 - x1)` | `(0,0) (L,0) (L,height) (0,height)` |
| opening (local to its wall) | `(pos - width/2, sill, 0)`, sill 0 for doors | none | `(0,0) (width,0) (width,height) (0,height)` |
| room | `(x, 0, -z)` | none | none |
| piece | `(x, y, -z)` | `(180 - angle)` degrees, in radians | none (`asset` = url) |
| infra item | `(x, h, -z)` | `atan2(-nx, nz)` | none |
| floor | `(0, 0, 0)` | 90 degrees about X: quaternion `(0.70711, 0, 0, 0.70711)` | the closed contour, each corner as `(px, -pz)` |

Wall corners and headings come from the chain of exterior walls, exactly as `Points()` builds them: the
first corner is `(ox, oz)`, the first heading is `h0` degrees, and for every wall
`corner[i+1] = corner[i] + (cos h, sin h) * width`, then `h += 180 - angle`. When the contour is closed,
the last corner is the first one.

Why `180 - angle` for pieces: glTF to Unity mirrors X, and Unity to the ITKP space mirrors Z, so together
a model turns by half a turn.

### C# reference

A sketch of the conversion with plain dictionaries (what `Firebase.Firestore` writes). It uses the C#
types of `ApartmentWallBuilder` (`Project`, `Wall`, `Inner`, `Opening`, `RoomLabel`, `Piece`,
`InfraItem`) and the wall chain of `Points()`.

```csharp
using System.Collections.Generic;
using UnityEngine;

static class VroomScene
{
    static Dictionary<string, object> V3(float x, float y, float z) =>
        new Dictionary<string, object> { ["x"] = x, ["y"] = y, ["z"] = z };

    static Dictionary<string, object> Yaw(float rad) => new Dictionary<string, object>
        { ["x"] = 0f, ["y"] = Mathf.Sin(rad / 2f), ["z"] = 0f, ["w"] = Mathf.Cos(rad / 2f) };

    static List<object> Rect(float w, float h) => new List<object> {
        new Dictionary<string, object> { ["x"] = 0f, ["y"] = 0f }, new Dictionary<string, object> { ["x"] = w, ["y"] = 0f },
        new Dictionary<string, object> { ["x"] = w, ["y"] = h }, new Dictionary<string, object> { ["x"] = 0f, ["y"] = h } };

    // plan (x, y, z) -> ITKP (x, y, -z)
    static Dictionary<string, object> At(float x, float y, float z) => V3(x, y, -z);

    static Dictionary<string, object> Obj(string id, string name, string type, string parent,
        Dictionary<string, object> position, Dictionary<string, object> rotation,
        Dictionary<string, object> vroom, params string[] tags)
    {
        var o = new Dictionary<string, object> {
            ["id"] = id, ["name"] = name, ["type"] = type,
            ["transform"] = new Dictionary<string, object> { ["position"] = position, ["rotation"] = rotation },
            ["metadata"] = new Dictionary<string, object> {
                ["tags"] = new List<object>(tags),
                ["properties"] = new Dictionary<string, object> { ["vroom"] = vroom } } };
        if (parent != null) o["parentId"] = parent;
        return o;
    }

    static Dictionary<string, object> OpeningProps(Opening op, int k) => new Dictionary<string, object> {
        ["part"] = "opening", ["index"] = k, ["pos"] = op.pos, ["width"] = op.width, ["sill"] = op.sill,
        ["height"] = op.height, ["window"] = op.window, ["closed"] = op.closed,
        ["hingeEnd"] = op.hingeEnd, ["swingBack"] = op.swingBack };

    static void AddOpenings(List<object> objects, string wallId, Opening[] ops)
    {
        if (ops == null) return;
        for (int k = 0; k < ops.Length; k++)
        {
            var op = ops[k];
            var o = Obj(wallId + "-op-" + k, op.window ? "Window" : "Door", op.window ? "WINDOW_FRAME" : "DOOR_FRAME",
                wallId, V3(op.pos - op.width / 2f, op.window ? op.sill : 0f, 0f), Yaw(0f), OpeningProps(op, k), "vroom:opening");
            o["boundary"] = Rect(op.width, op.height);
            objects.Add(o);
        }
    }

    /// pts: the corners from Points() (start of wall 0, then the end of every wall).
    public static Dictionary<string, object> ToScene(Project p, List<Vector2> pts, string id, string createdAtIso)
    {
        const string root = "vroom-apartment";
        var objects = new List<object> {
            Obj(root, p.name, "GROUP", null, V3(0, 0, 0), Yaw(0), new Dictionary<string, object> {
                ["format"] = 1, ["closed"] = p.closed, ["ox"] = p.ox, ["oz"] = p.oz, ["h0"] = p.h0,
                ["infraMode"] = p.infraMode, ["coachSeen"] = p.coachSeen }, "vroom:apartment") };

        float heading = p.h0;
        for (int i = 0; i < p.walls.Count; i++)
        {
            var w = p.walls[i];
            float len = Vector2.Distance(pts[i], pts[i + 1]);
            var o = Obj("wall-" + i, "Wall " + (i + 1), "WALL_FACE", root, At(pts[i].x, 0, pts[i].y),
                Yaw(heading * Mathf.Deg2Rad), new Dictionary<string, object> {
                    ["part"] = "exterior", ["index"] = i, ["width"] = w.width, ["height"] = w.height, ["angle"] = w.angle },
                "vroom:wall", "exterior");
            o["boundary"] = Rect(Mathf.Max(len, 0.01f), w.height);
            objects.Add(o);
            AddOpenings(objects, "wall-" + i, w.openings);
            heading += 180f - w.angle;
        }

        for (int i = 0; i < p.inner.Count; i++)
        {
            var w = p.inner[i];
            float len = new Vector2(w.x2 - w.x1, w.z2 - w.z1).magnitude;
            var o = Obj("inner-" + i, "Interior wall " + (i + 1), "WALL_FACE", root, At(w.x1, 0, w.z1),
                Yaw(Mathf.Atan2(w.z2 - w.z1, w.x2 - w.x1)), new Dictionary<string, object> {
                    ["part"] = "inner", ["index"] = i, ["x1"] = w.x1, ["z1"] = w.z1, ["x2"] = w.x2, ["z2"] = w.z2,
                    ["height"] = w.height, ["thickness"] = w.thickness }, "vroom:wall", "interior");
            o["boundary"] = Rect(Mathf.Max(len, 0.01f), w.height);
            objects.Add(o);
            AddOpenings(objects, "inner-" + i, w.openings);
        }

        if (p.closed && p.walls.Count >= 3)
        {
            var floor = new List<object>();
            for (int i = 0; i < pts.Count - 1; i++) floor.Add(new Dictionary<string, object> { ["x"] = pts[i].x, ["y"] = -pts[i].y });
            objects.Add(new Dictionary<string, object> {
                ["id"] = "floor", ["name"] = "Floor", ["type"] = "FLOOR", ["parentId"] = root,
                ["transform"] = new Dictionary<string, object> { ["position"] = V3(0, 0, 0), ["rotation"] =
                    new Dictionary<string, object> { ["x"] = 0.70710678f, ["y"] = 0f, ["z"] = 0f, ["w"] = 0.70710678f } },
                ["boundary"] = floor,
                ["metadata"] = new Dictionary<string, object> { ["tags"] = new List<object> { "vroom:derived" } } });
        }

        for (int i = 0; i < p.rooms.Count; i++)
        {
            var r = p.rooms[i];
            objects.Add(Obj("room-" + i, r.name, "ROOM", root, At(r.x, 0, r.z), Yaw(0), new Dictionary<string, object> {
                ["part"] = "room", ["index"] = i, ["x"] = r.x, ["z"] = r.z, ["name"] = r.name }, "vroom:room"));
        }

        for (int i = 0; i < p.furniture.Count; i++)
        {
            var f = p.furniture[i];
            var o = Obj("piece-" + i, f.title, "PROP", root, At(f.x, f.y, f.z), Yaw((180f - f.angle) * Mathf.Deg2Rad),
                new Dictionary<string, object> { ["part"] = "piece", ["index"] = i, ["title"] = f.title, ["url"] = f.url,
                    ["x"] = f.x, ["y"] = f.y, ["z"] = f.z, ["angle"] = f.angle }, "vroom:piece", "assetra");
            o["asset"] = f.url;
            objects.Add(o);
        }

        string[] nets = { "electrical", "water", "heating-ventilation", "gas", "low-voltage" };
        foreach (var it in p.infra)
        {
            objects.Add(Obj("infra-" + it.id, it.kind, "MARKER", root, At(it.x, it.h, it.z), Yaw(Mathf.Atan2(-it.nx, it.nz)),
                new Dictionary<string, object> { ["part"] = "infra", ["id"] = it.id, ["net"] = it.net, ["kind"] = it.kind,
                    ["x"] = it.x, ["z"] = it.z, ["h"] = it.h, ["nx"] = it.nx, ["nz"] = it.nz, ["w"] = it.w },
                "vroom:infra", "net:" + (it.net >= 0 && it.net < nets.Length ? nets[it.net] : it.net.ToString()), "kind:" + it.kind));
        }

        return new Dictionary<string, object> {
            ["schemaVersion"] = "1.1.0", ["sceneId"] = id, ["createdAt"] = createdAtIso,
            ["updatedAt"] = System.DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ"),
            ["units"] = "meters", ["coordinateSystem"] = "right-handed-y-up",
            ["origin"] = new Dictionary<string, object> { ["position"] = V3(0, 0, 0), ["rotation"] = Yaw(0) },
            ["metadata"] = new Dictionary<string, object> { ["tags"] = new List<object> { "vroom" },
                ["properties"] = new Dictionary<string, object> { ["vroom"] = new Dictionary<string, object> { ["format"] = 1 } } },
            ["objects"] = objects };
    }
}
```

Reading back is the reverse: walk `objects`, keep the ones with `metadata.properties.vroom`, and fill the
C# lists from those fields as described in "Reading a scene back". Firestore returns numbers as `double`
or `long`: convert them with `System.Convert.ToSingle`.

### Saving with the revision check

```csharp
using Firebase.Firestore;

async System.Threading.Tasks.Task<bool> SaveProject(string id, long openedRevision, Dictionary<string, object> scene, string name)
{
    var db = FirebaseFirestore.DefaultInstance;
    var doc = db.Collection("vroom_projects").Document(id);
    string uid = Firebase.Auth.FirebaseAuth.DefaultInstance.CurrentUser.UserId;
    long now = System.DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    return await db.RunTransactionAsync(async tx =>
    {
        var snap = await tx.GetSnapshotAsync(doc);
        if (snap.Exists && snap.GetValue<long>("revision") != openedRevision) return false;   // changed elsewhere: reload
        var data = new Dictionary<string, object> {
            ["name"] = name, ["scene"] = scene, ["revision"] = openedRevision + 1,
            ["updatedAt"] = now, ["updatedBy"] = uid, ["app"] = "vroom" };
        if (!snap.Exists)
        {
            data["ownerUid"] = uid;
            data["listingId"] = null;
            data["createdAt"] = now;
        }
        tx.Set(doc, data, SetOptions.MergeAll);   // keeps ownerUid, listingId and access of an existing project
        return true;
    });
}
```

## 4. Accounts

- **Players** keep signing in with Firebase Auth as now. A project a player creates has
  `ownerUid` = their uid.
- **Web editor users** sign in with custom tokens issued by the web editor's backend: uid `web-<id>`, claim
  `wid` (their web user id) and, for the web editor's admins, claim `webAdmin = true`. VRoom needs to do
  nothing about them; the rules below already handle them.
- **Who may open a project:** its creator, the super accounts, and, when the web editor has linked the
  project, the people its `access` field allows: `{ ownerId, public, viewers }` with web user ids. Public
  means anyone may view; otherwise only `ownerId` and the `viewers`. The web owner may also edit the
  project. The web editor's backend keeps this field up to date; VRoom only has to leave it alone.

## 5. Firestore rules

The Firebase project keeps **one** published rule set for all its apps (Assetra and the older VRoom blocks
live there too). Do not replace it: open Firebase console > Firestore Database > Rules, and merge the
functions and the two `match` blocks below into what is already there. Keep the existing blocks, such as
`users/{uid}` and `progress/{key}`.

```
rules_version = '2';

service cloud.firestore {
  match /databases/{database}/documents {

    function signedIn() {
      return request.auth != null;
    }

    // The web user id of the caller, or '' for VRoom players and guests.
    function webId() {
      return signedIn() ? request.auth.token.get('wid', '') : '';
    }

    function superUser() {
      let access = /databases/$(database)/documents/vroom_config/access;
      return signedIn() && (
        request.auth.token.get('webAdmin', false) == true ||
        (exists(access) && request.auth.uid in get(access).data.get('superUids', []))
      );
    }

    function projectOwner(data) {
      return signedIn() && data.ownerUid == request.auth.uid;
    }

    // Who the web editor lets in, copied onto the project by its backend:
    // access = { ownerId, public, viewers }. Public: everyone, guests too. Otherwise its owner and viewers.
    function webAccess(data) {
      let a = data.get('access', null);
      return a != null && (
        a.get('public', false) == true ||
        (webId() != '' && (a.get('ownerId', '') == webId() || webId() in a.get('viewers', [])))
      );
    }

    // The web owner may edit the project too.
    function webOwner(data) {
      let a = data.get('access', null);
      return a != null && webId() != '' && a.get('ownerId', '') == webId();
    }

    // listingId and access are written only by the web editor's backend (Admin SDK, no rules).
    function linkUnchanged() {
      return request.resource.data.get('listingId', null) == resource.data.get('listingId', null)
        && request.resource.data.get('access', null) == resource.data.get('access', null);
    }

    // vroom_projects/{projectId}: one apartment; `scene` is a 3D ITKP scene document.
    match /vroom_projects/{projectId} {
      allow get: if superUser()
        || projectOwner(resource.data)
        || webAccess(resource.data);

      // Lists: super accounts see everything, players list their own (where ownerUid == uid).
      allow list: if superUser() || (signedIn() && resource.data.ownerUid == request.auth.uid);

      allow create: if superUser() || (
        projectOwner(request.resource.data) &&
        request.resource.data.get('listingId', null) == null &&
        request.resource.data.get('access', null) == null
      );

      // The creator and the web owner may change a project; ownerUid, listingId and access never change here.
      allow update: if superUser() || (
        (projectOwner(resource.data) || webOwner(resource.data)) &&
        request.resource.data.ownerUid == resource.data.ownerUid &&
        linkUnchanged()
      );

      allow delete: if superUser() || projectOwner(resource.data);
    }

    // vroom_config/access: { superUids: [...] }, edited by hand in the console.
    match /vroom_config/{docId} {
      allow read: if superUser();
      allow write: if false;
    }
  }
}
```

Test the merged set in the console's Rules Playground before publishing: a player reading their own
project, a player reading someone else's project (denied), and a super account reading any project.

## 6. The super account

A super account can read and write every project. It needs no page in VRoom, only a setup in the
console:

1. Firebase console > Authentication > Users > Add user: create the account (email and password), and
   copy its **User UID**.
2. Firestore Database > Data: create the collection `vroom_config` with the document `access`:

   ```json
   { "superUids": ["<the User UID>"] }
   ```

3. To add or remove a super account later, edit that array in the console. Nobody can write it from an
   app (the rules forbid it).

Signed in with that account, VRoom can list all projects with an ordinary query on `vroom_projects`
(for example `orderBy("updatedAt", Descending).limit(100)`), open any of them and save it.

## 7. Checklist

1. Read and write `vroom_projects` as in sections 2 and 3.
2. List projects with `whereEqualTo("ownerUid", uid)`; keep `users/{uid}/progress/projects` updated while
   old builds are in use.
3. Save with the revision check and `app: "vroom"`; listen to the open project or read it again before
   saving.
4. Never write `listingId` or `access`.
5. Merge the rules (section 5) and set up the super account (section 6).
6. Floors: ignore every object with `vroom.level` greater than 0 until the editor supports floors, and
   when it does, read and write them as in "Floors". Never drop the floors of a project you did not edit:
   if your build has no floor support, save only after copying the objects with `level > 0` through
   unchanged.
7. Test the round trip: save a project from VRoom, change it in the web editor, open it again in VRoom,
   and the other way round. Nothing may be lost: walls, openings, rooms, furniture, networks, finishes and
   floors.
