"""Trie implementations for exact and prefix search."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, Iterable, List


@dataclass
class _TrieNode:
    children: Dict[str, "_TrieNode"] = field(default_factory=dict)
    is_terminal: bool = False


class Trie:
    """Prefix tree optimized for insert, exact search, and prefix checks."""

    def __init__(self, words: Iterable[str] | None = None):
        """Initialize the trie and optionally preload words.

        Time Complexity: O(total_characters) across all seeded words.
        Space Complexity: O(total_characters) in the stored prefixes.

        Edge cases:
        - `words=None` creates an empty trie.
        - Empty strings are allowed and mark the root as terminal.
        """

        self._root = _TrieNode()
        if words is not None:
            for word in words:
                self.insert(word)

    def insert(self, word: str) -> None:
        """Insert a word into the trie.

        Time Complexity: O(m), where m is len(word).
        Space Complexity: O(m) in the worst case for new nodes.

        Edge cases:
        - Raises ValueError when word is None.
        """

        if word is None:
            raise ValueError("word cannot be None")
        node = self._root
        for character in word:
            node = node.children.setdefault(character, _TrieNode())
        node.is_terminal = True

    def search(self, word: str) -> bool:
        """Return True when the exact word exists in the trie.

        Time Complexity: O(m).
        Space Complexity: O(1).
        """

        node = self._walk(word)
        return bool(node and node.is_terminal)

    def starts_with(self, prefix: str) -> bool:
        """Return True when at least one word starts with `prefix`.

        Time Complexity: O(m).
        Space Complexity: O(1).
        """

        return self._walk(prefix) is not None

    def words_with_prefix(self, prefix: str) -> List[str]:
        """Return all stored words that begin with `prefix`.

        Time Complexity: O(p + k), where p is len(prefix) and k is the total
        number of characters visited in the matching subtree.
        Space Complexity: O(k) for the output and traversal stack.
        """

        start = self._walk(prefix)
        if start is None:
            return []

        result: List[str] = []
        stack = [(start, prefix)]
        while stack:
            node, current = stack.pop()
            if node.is_terminal:
                result.append(current)
            for character in sorted(node.children.keys(), reverse=True):
                stack.append((node.children[character], current + character))
        return result

    def _walk(self, token: str) -> _TrieNode | None:
        if token is None:
            raise ValueError("token cannot be None")
        node = self._root
        for character in token:
            node = node.children.get(character)
            if node is None:
                return None
        return node


class NaivePrefixDictionary:
    """Reference implementation backed by a Python set."""

    def __init__(self, words: Iterable[str] | None = None):
        """Initialize the reference dictionary.

        Time Complexity: O(n) over seeded words.
        Space Complexity: O(n).
        """

        self._words = set()
        if words is not None:
            for word in words:
                self.insert(word)

    def insert(self, word: str) -> None:
        """Insert a word into the set.

        Time Complexity: O(1) average.
        Space Complexity: O(1) auxiliary.
        """

        if word is None:
            raise ValueError("word cannot be None")
        self._words.add(word)

    def search(self, word: str) -> bool:
        """Check exact membership.

        Time Complexity: O(1) average.
        Space Complexity: O(1).
        """

        if word is None:
            raise ValueError("word cannot be None")
        return word in self._words

    def starts_with(self, prefix: str) -> bool:
        """Check whether any stored word has the given prefix.

        Time Complexity: O(n * m) in the worst case.
        Space Complexity: O(1).
        """

        if prefix is None:
            raise ValueError("prefix cannot be None")
        return any(word.startswith(prefix) for word in self._words)

    def words_with_prefix(self, prefix: str) -> List[str]:
        """List matching words in sorted order.

        Time Complexity: O(n * m).
        Space Complexity: O(k) for the output.
        """

        if prefix is None:
            raise ValueError("prefix cannot be None")
        return sorted(word for word in self._words if word.startswith(prefix))
