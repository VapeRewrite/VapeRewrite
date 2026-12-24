export type ArrayVec3 = [x: number, y: number, z: number];
export type ArrayVec2 = [x: number, y: number];

export interface Vec3Like {
	x: number;
	y: number;
	z: number;
}

/** A really basic Vector3 class. */
export class SimpleVec3 {
	public static readonly ZERO = new SimpleVec3 /* all coords defaults to 0 */();
	constructor(
		public x: number = 0,
		public y: number = 0,
		public z: number = 0,
	) {}

	subtracted(from: SimpleVec3) {
		return new SimpleVec3(this.x - from.x, this.y - from.y, this.z - from.z);
	}

	added(from: SimpleVec3): SimpleVec3 {
		return new SimpleVec3(this.x + from.x, this.y + from.y, this.z + from.z);
	}

	distanceTo(other: SimpleVec3) {
		return Math.sqrt(this.distanceToSquared(other));
	}

	floored() {
		return new SimpleVec3(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z));
	}

	distanceToSquared(other: SimpleVec3) {
		const dx = this.x - other.x, dy = this.y - other.y, dz = this.z - other.z;
		return dx * dx + dy * dy + dz * dz;
	}

	toArray(): ArrayVec3 {
		return [this.x, this.y, this.z];
	}

	static fromVec3Like(v: Vec3Like): SimpleVec3 {
		return new SimpleVec3(v.x, v.y, v.z);
	}
	static fromFloatVec3(v: Vec3Like): SimpleVec3 {
		return SimpleVec3.fromVec3Like(v);
	}
	static fromThreeVec3(v: Vec3Like): SimpleVec3 {
		return SimpleVec3.fromVec3Like(v);
	}
	static fromArray(v: ArrayVec3): SimpleVec3 {
		return new SimpleVec3(v[0], v[1], v[2]);
	}
}

/** A really basic Vector2 class. */
export class SimpleVec2 {
	public static readonly ZERO = new SimpleVec2 /* all coords default to 0 */();
	constructor(
		public x: number = 0,
		public y: number = 0,
	) { }
	multiply(n: number) {
		return new SimpleVec2(this.x * n, this.y * n);
	}
}
