"""Least recently used cache implementations."""

from __future__ import annotations

from collections import OrderedDict
from typing import Dict, Generic, Hashable, List, Optional, Tuple, TypeVar

K = TypeVar("K", bound=Hashable)
V = TypeVar("V")


class LRUCache(Generic[K, V]):
    """Production LRU cache backed by OrderedDict."""

    def __init__(self, capacity: int):
        """Initialize the cache with a fixed positive capacity.

        Time Complexity: O(1).
        Space Complexity: O(capacity).

        Edge cases:
        - Raises ValueError when capacity <= 0.
        """

        if capacity <= 0:
            raise ValueError("capacity must be positive")
        self._capacity = capacity
        self._data: "OrderedDict[K, V]" = OrderedDict()

    def get(self, key: K) -> Optional[V]:
        """Return the cached value and mark the key as recently used.

        Time Complexity: O(1).
        Space Complexity: O(1).

        Edge cases:
        - Returns None for missing keys instead of raising.
        """

        if key not in self._data:
            return None
        self._data.move_to_end(key)
        return self._data[key]

    def put(self, key: K, value: V) -> None:
        """Insert or update a key and evict the least-recently-used entry.

        Time Complexity: O(1).
        Space Complexity: O(1) auxiliary.
        """

        if key in self._data:
            self._data.move_to_end(key)
        self._data[key] = value
        if len(self._data) > self._capacity:
            self._data.popitem(last=False)

    def items(self) -> List[Tuple[K, V]]:
        """Return cache contents ordered from least to most recently used.

        Time Complexity: O(n).
        Space Complexity: O(n).
        """

        return list(self._data.items())


class BruteForceLRUCache(Generic[K, V]):
    """Reference LRU cache implemented with lists and dictionaries."""

    def __init__(self, capacity: int):
        """Initialize the brute-force cache.

        Time Complexity: O(1).
        Space Complexity: O(capacity).
        """

        if capacity <= 0:
            raise ValueError("capacity must be positive")
        self._capacity = capacity
        self._values: Dict[K, V] = {}
        self._usage_order: List[K] = []

    def get(self, key: K) -> Optional[V]:
        """Return the cached value and refresh the usage order.

        Time Complexity: O(n) due to list updates.
        Space Complexity: O(1).
        """

        if key not in self._values:
            return None
        self._touch(key)
        return self._values[key]

    def put(self, key: K, value: V) -> None:
        """Insert or update a key and evict the oldest entry if needed.

        Time Complexity: O(n).
        Space Complexity: O(1) auxiliary.
        """

        if key in self._values:
            self._values[key] = value
            self._touch(key)
            return

        self._values[key] = value
        self._usage_order.append(key)
        if len(self._usage_order) > self._capacity:
            oldest = self._usage_order.pop(0)
            del self._values[oldest]

    def items(self) -> List[Tuple[K, V]]:
        """Return cache contents ordered from least to most recently used.

        Time Complexity: O(n).
        Space Complexity: O(n).
        """

        return [(key, self._values[key]) for key in self._usage_order]

    def _touch(self, key: K) -> None:
        self._usage_order.remove(key)
        self._usage_order.append(key)
