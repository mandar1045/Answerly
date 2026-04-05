"""String matching implementations for substring search."""

from __future__ import annotations

from typing import List


class KMPMatcher:
    """Knuth-Morris-Pratt matcher for efficient substring search."""

    def search_all(self, text: str, pattern: str) -> List[int]:
        """Return all starting indices where `pattern` occurs in `text`.

        Time Complexity: O(n + m), where n=len(text) and m=len(pattern).
        Space Complexity: O(m) for the prefix table.

        Edge cases:
        - Raises ValueError when text or pattern is None.
        - Returns every valid start index when pattern is empty.
        """

        if text is None or pattern is None:
            raise ValueError("text and pattern cannot be None")
        if pattern == "":
            return list(range(len(text) + 1))

        prefix = self._build_prefix_table(pattern)
        matches: List[int] = []
        matched = 0

        for index, character in enumerate(text):
            while matched > 0 and pattern[matched] != character:
                matched = prefix[matched - 1]

            if pattern[matched] == character:
                matched += 1
                if matched == len(pattern):
                    matches.append(index - len(pattern) + 1)
                    matched = prefix[matched - 1]

        return matches

    def _build_prefix_table(self, pattern: str) -> List[int]:
        prefix = [0] * len(pattern)
        matched = 0
        for index in range(1, len(pattern)):
            while matched > 0 and pattern[matched] != pattern[index]:
                matched = prefix[matched - 1]
            if pattern[matched] == pattern[index]:
                matched += 1
                prefix[index] = matched
        return prefix


class NaiveStringMatcher:
    """Reference string matcher using direct window comparison."""

    def search_all(self, text: str, pattern: str) -> List[int]:
        """Return all matching start indices by scanning every window.

        Time Complexity: O(n * m).
        Space Complexity: O(1) auxiliary, excluding the output.
        """

        if text is None or pattern is None:
            raise ValueError("text and pattern cannot be None")
        if pattern == "":
            return list(range(len(text) + 1))

        matches: List[int] = []
        for index in range(0, len(text) - len(pattern) + 1):
            if text[index : index + len(pattern)] == pattern:
                matches.append(index)
        return matches
