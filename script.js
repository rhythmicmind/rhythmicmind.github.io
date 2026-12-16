constructor(type = "medium") {
    const types = {
        small:  { size: [10, 18], speed: [1.2, 1.8] },
        medium: { size: [20, 30], speed: [0.7, 1.2] },
        large:  { size: [35, 48], speed: [0.4, 0.7] },
        giant:  { size: [55, 70], speed: [0.2, 0.4] }
    };

    const config = types[type];
    const random = (min, max) =>
        min + Math.random() * (max - min);

    this.x = Math.random() * width;
    this.y = Math.random() * height;
    this.angle = Math.random() * Math.PI * 2;

    this.type = type;
    this.size = random(...config.size);
    this.speed = random(...config.speed);

    this.turnSpeed = 0.03 * (25 / this.size);
    this.wiggle = Math.random() * 100;

    this.attraction = random(0.008, 0.025);
    this.tailSpeed = random(0.7, 1.3);
}
