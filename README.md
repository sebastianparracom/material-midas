# Material Midas

**Pruébalo: https://sebastianparracom.github.io/material-midas/**

Tu mano y tu brazo cambian de material en vivo, frente a la cámara. Corre en el navegador, sin claves. El video no sale de tu equipo.

## Abrirlo

```bash
python3 -m http.server 8137
```

Abre http://localhost:8137 y pulsa **Activar cámara**.

## Controles

| Tecla | Qué hace |
|---|---|
| `1` a `6` | Vidrio, seda, bismuto, silicio/OLED, hielo, fuego |
| Cursor | Mueve la luz |
| `S` | Compara: mitad real, mitad material |
| `R` | Graba un video de la pantalla |
| `H` | Oculta los botones |

## Para que se vea bien

- Lleva el brazo descubierto: una manga larga cuenta como ropa y no cambia.
- Al empezar, deja la mano fuera de cámara dos segundos. Así la página aprende tu fondo, y el vidrio y el hielo se ven transparentes.
- Usa buena luz y un fondo de color distinto a tu piel.

## Cómo funciona

1. `js/worker.js` busca la mano (21 puntos) y la piel con MediaPipe. Limita cada dedo a su ancho y sigue el brazo desde la muñeca, para no tomar la cara.
2. `shaders/refine.frag` ajusta el borde y `shaders/geometry.frag` crea la forma 3D.
3. `shaders/plate.frag` recuerda el fondo que tapa la mano.
4. `shaders/materials/` dibuja el material elegido.

## De dónde sale cada material

| Material | Estudio de glsl-studies |
|---|---|
| Vidrio | `ceramics/06` |
| Seda | `textiles/06` + `fibres/03` |
| Bismuto | `minerals/13` |
| Silicio/OLED | `electronics/04` + `electronics/01` |
| Hielo | `ice/03` + `ceramics/07` |
| Fuego | `thermal/06` + `thermal/05` |

Los estudios son escenas completas, así que adapté sus fórmulas a la mano; no son copias exactas.

## Medido

Chrome, Apple M2 Pro, 1280×720, con un video como cámara: 60 imágenes por segundo y la mano se actualiza de 25 a 29 veces por segundo. Sin errores y sin llamadas a otros servidores.

Para repetir la prueba: `scripts/verify.py VIDEO.mjpeg` (necesita Python con Playwright y Chrome).

## Publicarlo

Son archivos estáticos: sirve cualquier hosting con https. La cámara no funciona sin https.

Créditos y licencias: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
