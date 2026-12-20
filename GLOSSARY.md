# Glossary

## Folder tree

The parent/child hierarchy of a user's folders, represented as flat folder rows.
Pure folder-tree helpers operate only on the rows they are given; visibility is
an explicit loader scope (`active` or `all`), not a helper concern. The
folder-tree module owns adjacency rules: parent index, subtree, ancestor chain,
path, descendant checks, top-most roots, and the folder-name schema/validation.
Active-folder lookup and the folder row projection live in the folder query
module.

## Move destination

A folder or root (represented as `null`) that moved items can enter. The
move-destination module owns destination options, exclusion of moved folder
subtrees, and target legality. The current folder is omitted from options, root
is selectable only when already inside a folder, and droppable-id sentinels stay
inside the drag-and-drop adapter.

## Trash unit

A trashed file or folder together with everything moved to trash with it,
keyed by `trashRootId`. The trash-unit module owns root visibility predicates,
folder-subtree expansion, restore/detach rules, and permanent purge. Actions
authorize and revalidate; the trash UI only renders and reconciles results.

## Upload session

One upload run from queued files to saved files. The upload-session module owns
folder-path keys and dedupe, status transitions, and orchestration through
injected server actions and storage posting. The dialog renders session state,
and the upload actions return results keyed by request key or upload id.

## Zip archive plan

The ordered directory and file entries of a folder download before any object
bytes stream. The folder-archive module owns path sanitization, collision
suffixes, and traversal order as a pure plan; streaming maps those entries to
archiver with lazy S3 reads.

## Product tour

One guided tour shown on the first visit to My drive and replayable from the
user menu. The tour-steps module owns the ordered step list and the admin-only
dashboard step; driver.js owns the overlay and popover. Completion is stored on
the user row and only set when the tour ends without errors.
