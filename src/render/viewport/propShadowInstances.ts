export function compactPropShadows<T>(
  candidates: Iterable<T>, visible: (candidate: T) => boolean, write: (index: number, candidate: T) => void,
): number {
  let count = 0;
  for (const candidate of candidates) {
    if (visible(candidate)) write(count++, candidate);
  }
  return count;
}

export function writePropShadowInstance(
  matrices: Pick<Float32Array, "set">, opacities: { [index: number]: number },
  index: number, matrix: ArrayLike<number>, opacity: number,
) {
  matrices.set(matrix, index * 16);
  opacities[index] = opacity;
}
