"""Disjoint-set union data structures."""

from __future__ import annotations

from typing import List


class UnionFind:
    """Disjoint-set union with path compression and union by rank."""

    def __init__(self, size: int):
        """Create `size` singleton sets.

        Time Complexity: O(n).
        Space Complexity: O(n).

        Edge cases:
        - Raises ValueError when size <= 0.
        """

        if size <= 0:
            raise ValueError("size must be positive")
        self._parent = list(range(size))
        self._rank = [0] * size

    def find(self, value: int) -> int:
        """Return the representative for `value`.

        Time Complexity: O(alpha(n)) amortized.
        Space Complexity: O(alpha(n)) recursion depth in the worst case.

        Edge cases:
        - Raises IndexError when value is out of bounds.
        """

        self._validate(value)
        if self._parent[value] != value:
            self._parent[value] = self.find(self._parent[value])
        return self._parent[value]

    def union(self, left: int, right: int) -> bool:
        """Merge the sets containing `left` and `right`.

        Time Complexity: O(alpha(n)) amortized.
        Space Complexity: O(1).

        Returns True when a merge happens and False when both values are
        already in the same set.
        """

        left_root = self.find(left)
        right_root = self.find(right)
        if left_root == right_root:
            return False

        if self._rank[left_root] < self._rank[right_root]:
            left_root, right_root = right_root, left_root

        self._parent[right_root] = left_root
        if self._rank[left_root] == self._rank[right_root]:
            self._rank[left_root] += 1
        return True

    def connected(self, left: int, right: int) -> bool:
        """Return True when `left` and `right` are in the same set.

        Time Complexity: O(alpha(n)) amortized.
        Space Complexity: O(1).
        """

        return self.find(left) == self.find(right)

    def _validate(self, value: int) -> None:
        if value < 0 or value >= len(self._parent):
            raise IndexError("value is out of bounds")


class NaiveDisjointSet:
    """Reference disjoint-set implementation using component labels."""

    def __init__(self, size: int):
        """Create singleton components for the given size.

        Time Complexity: O(n).
        Space Complexity: O(n).
        """

        if size <= 0:
            raise ValueError("size must be positive")
        self._component = list(range(size))

    def find(self, value: int) -> int:
        """Return the component label for `value`.

        Time Complexity: O(1).
        Space Complexity: O(1).
        """

        self._validate(value)
        return self._component[value]

    def union(self, left: int, right: int) -> bool:
        """Merge components by relabeling every matching element.

        Time Complexity: O(n).
        Space Complexity: O(1).
        """

        left_label = self.find(left)
        right_label = self.find(right)
        if left_label == right_label:
            return False

        for index, label in enumerate(self._component):
            if label == right_label:
                self._component[index] = left_label
        return True

    def connected(self, left: int, right: int) -> bool:
        """Return True when both values share the same component label.

        Time Complexity: O(1).
        Space Complexity: O(1).
        """

        return self.find(left) == self.find(right)

    def _validate(self, value: int) -> None:
        if value < 0 or value >= len(self._component):
            raise IndexError("value is out of bounds")
