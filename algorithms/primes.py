"""Prime-number helpers for common coding and systems tasks."""

from __future__ import annotations

from math import isqrt
from typing import List


class PrimeSieve:
    """Prime utility backed by the Sieve of Eratosthenes."""

    def primes_up_to(self, limit: int) -> List[int]:
        """Return all primes p such that 2 <= p <= limit.

        Time Complexity: O(n log log n).
        Space Complexity: O(n).

        Edge cases:
        - Returns an empty list when limit < 2.
        - Raises ValueError when limit is None.
        """

        if limit is None:
            raise ValueError("limit cannot be None")
        if limit < 2:
            return []

        is_prime = [True] * (limit + 1)
        is_prime[0] = False
        is_prime[1] = False

        for value in range(2, isqrt(limit) + 1):
            if not is_prime[value]:
                continue
            step_start = value * value
            for composite in range(step_start, limit + 1, value):
                is_prime[composite] = False

        return [value for value, prime in enumerate(is_prime) if prime]

    def is_prime(self, value: int) -> bool:
        """Check primality using trial division up to sqrt(value).

        Time Complexity: O(sqrt(n)).
        Space Complexity: O(1).
        """

        if value < 2:
            return False
        if value in (2, 3):
            return True
        if value % 2 == 0:
            return False

        limit = isqrt(value)
        for divisor in range(3, limit + 1, 2):
            if value % divisor == 0:
                return False
        return True


class NaivePrimeChecker:
    """Reference prime helper using straightforward scans."""

    def primes_up_to(self, limit: int) -> List[int]:
        """Return primes up to `limit` by checking each candidate individually.

        Time Complexity: O(n * sqrt(n)).
        Space Complexity: O(k) for the output.
        """

        if limit is None:
            raise ValueError("limit cannot be None")
        return [candidate for candidate in range(2, limit + 1) if self.is_prime(candidate)]

    def is_prime(self, value: int) -> bool:
        """Check primality by trying every divisor from 2 through value-1.

        Time Complexity: O(n).
        Space Complexity: O(1).
        """

        if value < 2:
            return False
        for divisor in range(2, value):
            if value % divisor == 0:
                return False
        return True
