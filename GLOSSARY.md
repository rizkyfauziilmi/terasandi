# Glossary

## Folder tree

The parent/child hierarchy of a user's folders, represented as flat folder rows.
Pure folder-tree helpers operate only on the rows they are given; visibility is
an explicit loader scope (`active` or `all`), not a helper concern. The
folder-tree module owns adjacency rules: parent index, subtree, ancestor chain,
path, descendant checks, and top-most roots.
