'use strict'

/** 以 800 × 560 为画布坐标，缓存剪影轮廓供粒子飘散和回聚使用。 */
window.createWhalesong = (c) => {
  const { sin, cos, PI } = Math
  const cursor = { x: -1000, y: 0 }
  const modelX = 85,
    size = 0.975
  let base, modelY
  const tau = PI * 2
  let seed = 571928
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const limit = x => Math.max(0, Math.min(x, 1))
  const smooth = x => limit(x) ** 2 * (3 - 2 * limit(x))
  const points = []
  const measure = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  let collect = true
  function shape(d, color = '#000') {
    c.fillStyle = color
    c.fill(new Path2D(d))
    if (!collect) return
    measure.setAttribute('d', d)
    const length = measure.getTotalLength(),
      matrix = base.multiply(c.getTransform())
    for (let i = rand() * 3; i < length; i += 2.8) {
      const { x, y } = matrix.transformPoint(measure.getPointAtLength(i))
      if (x < 0 || x > 800 || y < 0 || y > 560) continue
      points.push({ x, y, s: 0.65 + rand() * 2.4, a: rand() * tau, r: rand(), v: rand() })
    }
  }
  const cut = d => shape(d, 'white')
  function dot(x, y, r, color = 'black') {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fill()
  }
  const sparkle = new Path2D('M0 -1Q.06 -.1 .76 0Q.06 .08 0 1Q-.06 .08 -.76 0Q-.06 -.1 0 -1')
  function star(x, y, r, color = 'black') {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    c.fillStyle = color
    c.fill(sparkle)
    c.restore()
  }

  function stroke(d, width = 2, color = 'black') {
    c.strokeStyle = color
    c.lineWidth = width
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.stroke(new Path2D(d))
  }
  function lace(d, w = 3) {
    cut(d)
    stroke(d, w)
  }
  function tail(t) {
    const sway = sin(t * 1.41)
    c.save()
    c.translate(663 + sway * 8, 487 + 8 * cos(t * 1.41))
    c.rotate(-0.08 * sway - 0.17)
    c.scale(0.78, 0.78)
    c.translate(-598, -700)
    shape(
      'M429 797 C574 791 586 753 598 715 Q601 700 578 696 C525 686 496 633 498 552 Q502 542 519 571 C544 618 525 638 578 648 Q595 652 600 657 C600 612 655 607 663 557 Q666 541 671 561 C697 652 632 680 622 699 Q616 704 619 726 C626 836 500 949 426 910Z',
    )
    cut(
      'M506 574 Q521 660 568 678 Q514 665 506 574 M608 689 Q670 641 668 577 Q681 635 608 689 M598 764 Q559 856 469 868 Q547 849 598 764',
    )
    star(580, 666, 9, 'white')
    c.restore()
  }
  function ringlets(t) {
    const a = sin(t * 1.54),
      b = sin(t * 1.54 - 1.1),
      d = sin(t * 1.54 - 2.1)
    shape(`M281 148 Q343 66 419 146 C422 223 528 ${279 + b * 10} 493 ${302 + b * 13}
    C509 ${331 + b * 10} 567 ${422 + a * 6} 508 445 C544 422 518 386 512 386
    Q536 432 475 450 Q497 433 492 410 Q456 484 375 446
    L340 452 Q312 449 268 485 C201 ${540 + d * 10} 140 ${561 + 12 * d} 142 ${490 + 12 * d}
    C111 ${550 + 16 * d} 174 ${593 + d * 12} 60 ${612 + d * 10}
    C30 ${618 + d * 16} 26 ${565 + d * 14} 48 ${577 + d * 11}
    C28 ${623 + d * 9} 116 ${622 + d * 6} 127 ${560 + d * 9}
    C72 ${613 + d * 12} ${7 + d * 11} 548 43 ${518 + d * 15}
    Q39 ${537 + d * 14} 53 ${541 + d * 12}
    Q44 ${503 + d * 19} 79 ${505 + d * 14}
    C41 ${516 + d * 11} 83 ${584 + d * 9} 118 ${535 + d * 11}
    Q129 ${513 + d * 16} 98 ${480 + d * 8}
    C20 ${453 + b * 15} 73 ${363 + b * 12} 124 365
    Q152 365 157 ${355 + 8 * a} C123 ${277 + a * 11} 229 ${301 - a * 17} 268 205 Z`)
    cut(`M425 178 C437 231 507 ${250 + b * 11} 481 ${294 + b * 10} Q471 251 425 178
    M459 231 C534 317 484 269 512 351 Q482 303 478 285
    M475 376 Q533 418 488 433 Q511 415 475 376
    M260 247 C177 ${325 + a * 14} 169 ${254 + a * 11} 151 ${337 + 6 * a} Q165 319 181 315 Q161 351 164 358 Q202 ${345 + 7 * a} 235 302 Q258 277 260 247
    M167 ${418 + b * 11} Q193 ${441 + b * 14} 229 ${393 + 8 * b} Q191 ${416 + b * 11} 167 ${409 + b * 11}
    M237 396 Q191 ${461 + b * 9} 149 ${408 + b * 12} C92 ${407 + b * 12} 122 ${477 + b * 10} 186 ${450 + b * 6} Q255 ${423 + b * 9} 237 396
    M69 ${415 + b * 13} Q61 ${458 + b * 11} 110 ${476 + b * 14} Q78 ${450 + b * 12} 69 ${415 + b * 13}
    M230 430 Q168 ${495 + b * 10} 95 ${421 + b * 19} Q142 ${489 + b * 12} 177 479 Q206 468 230 430`)
    shape(`M271 217 C234 293 137 ${296 + a * 22} 142 ${230 + a * 15} C133 ${297 + a * 18} 228 296 271 217
      M238 292 Q178 ${357 + b * 14} 123 ${310 + b * 15} C88 ${287 + b * 12} 111 ${232 + b * 11} 143 ${274 + b * 11} C112 ${226 + b * 9} 77 ${296 + b * 14} 123 ${316 + b * 13} Q178 ${363 + b * 10} 238 292
      M165 ${357 + b * 12} C108 ${352 + b * 12} 80 ${291 + b * 18} 67 ${365 + b * 12} Q68 ${385 + b * 10} 106 370 Q54 ${395 + b * 8} 56 ${350 + b * 12} C62 ${290 + b * 12} 131 ${330 + b * 11} 165 ${322 + b * 10} Z
      M184 ${353 + a * 11} C69 ${385 + b * 16} ${5 + 10 * d} ${459 + d * 14} ${49 + d * 10} ${465 + d * 10} Q65 465 56 ${445 + d * 14} C82 ${486 + d * 11} ${9 + 11 * d} 472 ${39 + d * 8} ${416 + d * 5} Q65 ${364 + d * 11} 184 ${353 + a * 11}
      M167 451 C110 ${509 + d * 11} 143 ${548 + d * 14} 90 ${528 + d * 10} C139 ${561 + d * 12} 115 ${519 + d * 17} 167 451`)
    cut(`M267 219 Q238 276 171 ${290 + 11 * a} Q239 270 267 219
      M247 273 Q220 ${334 + 14 * b} 162 ${337 + b * 13} Q199 ${348 + b * 12} 247 273
      M271 285 C221 ${405 + 18 * a} 68 ${314 + 13 * b} 86 ${427 + 14 * d} C91 ${337 + 14 * b} 227 ${417 + a * 9} 271 285
      M257 332 Q227 384 133 ${393 + 8 * b} Q223 395 257 332
      M73 ${403 + 13 * b} Q77 358 152 ${363 + 10 * a} Q96 ${355 + 9 * a} 73 ${403 + 13 * b}
      M99 ${433 + 11 * b} Q185 ${499 + 16 * d} 98 ${566 + d * 12} Q199 ${510 + d * 12} 99 ${433 + 11 * b}
      M37 ${535 + d * 14} Q61 ${601 + d * 12} 119 ${554 + d * 11} Q63 ${595 + d * 12} 37 ${535 + d * 14}
      M421 190 Q455 232 461 298 Q444 225 421 190
      M488 294 Q526 357 495 371 Q514 348 488 294`)
  }
  function gown(t) {
    const s = sin(1.53 * t)
    c.save()
    c.translate(346, 435)
    c.rotate(0.011 * s)
    c.translate(-346, -435)
    shape('M339 421 Q301 489 244 525 Q199 544 145 505 L96 600 H510 L487 534 Q474 474 443 425Z')
    cut(
      'M42 720 Q90 690 218 848 Q96 676 42 720 M136 530 Q66 639 53 689 Q80 617 136 530 M165 541 Q234 624 297 548 Q249 607 165 541 M141 558L114 773L125 786Z',
    )
    c.restore()
    // 围裙与荷叶边
    lace(
      'M341 422 Q308 441 247 498 L237 529 L297 485 Q276 511 290 541 Q278 553 292 563 Q282 588 298 600 Q282 618 302 634 Q299 666 315 672 Q313 699 340 701 Q350 724 367 721 Q385 743 403 736 Q418 754 436 741 Q457 750 466 726 Q495 716 488 697 Q516 683 500 661 Q523 648 507 622 Q518 603 508 588 Q522 565 501 553 Q511 537 494 521 L504 505 L481 489 L505 467 L450 441 L435 417Z',
      4,
    )
    stroke('M332 443 Q269 622 373 693 Q426 727 461 691 C510 646 485 504 443 432', 3)
    shape(
      'M342 441 Q304 529 335 616 Q306 557 328 487 M448 448 Q497 553 462 659 Q484 599 448 448 M317 467 L296 479 L311 492 M326 628L311 646L329 639 M362 693L353 705L369 699 M409 711L420 736L421 712 M478 670L494 663L482 657 M491 563L508 552L491 554 M463 465L488 486L494 471Z',
    )
  }

  function dress() {
    // 托掌与袖口
    shape('M423 319 Q466 383 504 339 L525 305 L552 347 Q510 401 466 427 Q447 426 422 387Z')
    cut(
      'M458 371 Q485 372 502 340 Q483 375 458 377 M442 384 Q465 423 482 407 Q462 430 442 384 M498 345 Q515 377 535 369 L531 375 Q506 378 494 353',
    )
    lace(
      'M507 327 Q510 310 517 301 Q522 294 536 305 L555 316 Q567 341 556 345 Q565 356 546 360 L533 365 Q502 356 507 327Z',
    )
    shape('M518 317 Q503 343 534 357 Q513 335 518 317 M543 341L560 333L554 340 M536 350L549 348L543 354')
    lace(
      'M522 321 Q531 296 548 286 Q561 278 570 266 Q577 258 578 280 L584 285 Q573 259 582 262 Q587 262 594 283 Q610 261 616 267 Q618 271 605 286 Q624 279 627 286 L596 301 L577 317 Q571 321 553 323 Q543 326 537 340Z',
    )
    stroke(
      'M548 288 L564 281 L572 292 M563 281 L575 276 M575 279 L582 291 L577 293 L570 285 M583 284 Q590 296 578 313 M594 285 L587 299 M605 286 L589 299 M560 312 L568 311',
      2.45,
    )
    // 肩带、领结与腰封
    shape(
      'M269 232 L341 211 L377 188 L385 241 Q461 254 484 325 L463 353 L447 366 L445 433 L337 435 Q348 415 321 375 L302 342 L266 328Z',
    )
    lace('M334 212 L377 201 L382 238 Q397 254 413 271 L425 307 Q405 310 382 302 L341 307 L329 262 L341 245Z')
    shape('M330 238 Q361 256 384 233 L390 246 Q367 264 332 249Z')
    lace('M261 315 Q247 300 257 285 Q248 265 264 254 Q262 229 279 236 L295 252 L279 302Z')
    lace(
      'M345 304 Q366 297 395 306 Q426 293 442 306 Q472 331 455 357 Q449 367 431 364 Q413 359 372 367 Q345 372 344 347Z',
    )
    stroke('M401 306Q418 328 408 363 M376 305 Q363 322 373 361 M428 300 Q445 327 437 362', 1.6)
    lace('M321 251 Q300 251 293 267 Q284 279 299 290 Q286 307 306 313 Q298 325 313 331 Q304 347 327 360 L325 313Z')
    lace('M415 258 Q429 236 437 248 Q443 255 443 265 Q459 269 445 283 Q456 297 449 305 L433 295Z')
    shape(
      'M338 266 Q347 249 372 262 Q399 246 407 263 L405 282 L386 275 L418 300 L405 310 L377 283 L386 306 L362 307 L367 279 L351 290Z',
    )
    cut(
      'M347 260 Q363 259 371 272 L358 266 M381 265 Q399 252 401 273 L395 263 M372 279 L368 301 L376 301 M386 280 L407 305 L407 301',
    )
    star(374, 268, 10, 'white')
    for (const [x, y] of [
      [406, 307],
      [411, 326],
      [413, 349],
    ])
      dot(x, y, 3.8)
    for (const [x, y] of [
      [385, 375],
      [432, 375],
      [387, 400],
      [430, 402],
    ])
      dot(x, y, 4, 'white')
    cut(
      'M363 370 Q386 366 447 365 L448 368 Q397 366 363 370 M378 379 L382 412 L375 412 M440 383 L435 411 L441 410 M327 348 L346 397 L334 364',
    )
    lace('M342 416 Q386 406 444 415 L446 435 Q399 432 340 434Z')
    // 提裙
    shape('M302 285 Q267 294 253 332 Q222 354 266 374 L263 410 L211 454 L244 487 L303 444 L312 376 Q338 362 306 318Z')
    cut(
      'M252 342 Q255 319 284 309 Q267 318 252 342 M249 354 Q257 368 280 364 L266 372 Q247 363 249 354 M275 372 Q296 352 310 378 Q300 365 275 372 M270 415 Q279 389 302 414 Q278 398 270 415 M276 421 L296 411 L300 415 M240 445 L274 417 L246 446 M222 450 Q253 453 249 482 L254 479 Q254 451 222 450',
    )
    lace('M174 447 Q210 449 222 458 Q246 473 219 515 L203 520 Q172 507 170 492 L178 478 Q167 468 174 447Z')
    shape('M170 477 Q186 457 204 477 L211 495 L228 484 Q211 495 213 511 L201 493 L172 487 M183 452 L205 455 L194 460')
    lace(
      'M202 475 Q185 484 141 494 L110 518 Q109 527 127 517 L126 534 L134 542 L148 534 Q156 514 171 514 Q147 540 160 538 L203 511 L211 494Z',
    )
    stroke('M127 516 L145 502 L153 498 M133 513 L135 536 M139 510 L141 527 M154 511 L171 513 M170 529 L191 517', 2)
    star(235, 462, 6, 'white')
  }
  function eye(x, y, left, blink) {
    c.save()
    c.translate(x, y)
    c.rotate(-0.265)
    c.scale(left ? 0.89 : 1, 1)
    const lid = 1 - blink
    c.save()
    c.translate(0, 4 * blink)
    c.scale(1, Math.max(0.01, lid))
    c.fillStyle = '#000'
    c.beginPath()
    c.ellipse(0, 0, 11.1, 12.2, 0, 0, tau)
    c.fill()
    dot(-4, -5, 3.5, 'white')
    dot(5, 3, 1.7, 'white')
    c.restore()
    const y0 = blink * 13
    c.translate(0, y0)
    c.fillStyle = '#000'
    if (left) c.scale(-1, 1)
    c.fill(new Path2D('M-19 3 Q-6 -23 18 -9 L24 -13 L21 -6 L27 -7 L22 -2 L19 8 Q15 -7 2 -8 Q-10 -11 -19 3'))
    c.restore()
  }
  function face(t, dark) {
    const a = sin(t * 1.54),
      b = sin(t * 1.54 - 1),
      blink = Math.exp(-Math.pow(((t % 4.71) - 3.36) * 17, 2))
    // 发箍、呆毛
    c.save()
    c.translate(333, 220)
    c.rotate(0.017 * a)
    c.translate(-333, -220)
    shape(
      `M313 50 C302 ${2 - 4 * b} ${246 + 6 * b} 31 ${235 + 5 * b} 63 Q${227 + 6 * b} 86 ${248 + 6 * b} 85 Q${223 + 6 * b} 99 ${231 + 5 * b} 65 C${245 + 6 * b} 14 303 ${2 + 3 * a} 316 47Z`,
    )
    shape(
      'M246 146 C254 45 320 40 363 53 Q430 76 435 149 L423 177 Q456 213 416 249 L394 240 L364 221 L310 233 Q230 232 246 146',
    )
    lace(
      'M247 149 Q239 135 247 121 Q243 109 252 96 Q250 79 264 73 Q266 61 278 61 Q286 44 298 48 Q306 36 319 41 Q328 32 343 37 L345 42 L358 45 Q360 35 377 47 L381 56 Q397 56 401 74 Q412 75 413 90 Q427 100 425 113 L423 130 Q406 88 368 72 Q287 36 247 149Z',
      3,
    )
    shape(
      'M248 130 Q277 57 328 59 Q286 64 248 138 M333 58 Q388 53 422 123 Q389 62 333 58 M262 74L270 94L259 84 M276 60L287 77L283 59 M295 46L303 64L302 48 M317 39L323 56L322 40 M343 39L338 57L346 41 M360 43L356 58L366 42 M382 57L375 66L387 58 M401 74L389 78L407 78 M413 90L405 96L418 94',
    )
    // 鲸鳍耳与蝴蝶结
    shape(`M262 169 Q242 ${206 + 4 * b} 211 ${228 + 7 * b} C196 ${237 + 6 * b} 263 ${231 + 5 * b} 291 206Z
    M417 119 Q457 ${168 - 5 * b} 497 ${178 - 7 * b} Q504 ${182 - 6 * b} 480 ${186 - 6 * b} Q439 ${201 - 6 * b} 408 179Z`)
    cut(`M218 ${228 + 6 * b} Q248 ${221 + 6 * b} 268 203 L275 214 Q262 ${227 + 3 * b} 218 ${228 + 6 * b}
    M422 162 Q441 ${183 - 6 * b} 491 ${181 - 7 * b} Q442 ${194 - 5 * b} 426 182Z`)
    lace('M416 123 Q426 122 433 131 Q449 114 447 126 L448 145 L432 141 L422 153Z', 3)
    shape('M417 124 L433 133 L445 125 L435 137 L445 144 L430 139 L425 148 L427 134Z')
    // 面部与刘海
    lace(
      'M278 139 Q291 109 343 99 Q389 113 399 146 Q407 169 396 198 Q371 227 352 235 Q345 237 308 224 Q289 213 281 184Z',
      3,
    )
    stroke('M286 155 Q295 140 307 147 M345 131 Q363 123 374 134', 2.3)
    if (dark) {
      shape(
        'M286 177 Q303 190 325 174 Q310 195 292 185 L286 185 L290 183Z M348 166 Q369 170 387 147 L385 154 L391 152 L385 158 Q368 178 348 166',
      )
    } else {
      eye(308, 178, true, blink)
      eye(367, 159, false, blink)
    }
    stroke('M332 186L331 188', 2)
    if (dark) {
      stroke('M332 205 Q345 215 356 197', 3.5)
    } else {
      shape('M330 204 Q340 198 354 197 Q361 200 355 211 Q343 226 330 204Z')
      cut('M336 209 Q346 201 354 205 Q348 220 336 209')
    }
    stroke('M295 195l-1 4 M301 194l-1 4 M307 193l-1 4 M374 176l-2 5 M380 175l-2 4 M386 174l-2 4', 1.45)
    shape(
      'M275 162 Q287 127 293 120 Q294 147 323 168 L319 157 L330 167 L345 158 Q350 135 343 107 Q368 114 385 148 Q396 178 373 185 Q391 184 396 175 Q396 190 376 194 Q406 196 416 159 Q416 79 331 62 Q269 67 249 147 Q236 186 269 208 Q284 222 308 212 Q287 211 286 179 L294 193 Q281 168 283 143Z',
    )
    cut(
      'M287 94 Q257 158 286 200 Q249 167 287 94 M266 119 Q235 184 282 205 Q240 176 266 119 M299 104 Q301 140 335 157 Q314 143 299 104 M317 79 Q339 103 340 144 Q344 102 317 79 M344 83 Q381 105 389 142 Q386 101 344 83 M385 104 Q429 155 386 196 Q422 149 385 104 M291 110 L295 93 L299 100 L305 93 L309 103 M357 95 L364 97 L368 94 L377 108 M271 150 L268 159 L263 154',
    )
    shape(`M266 117 Q235 ${184 + a * 7} 213 ${164 + a * 9} Q234 ${189 + a * 9} 266 117
    M277 208 C310 231 ${351 + b * 8} 260 ${312 + 9 * b} 282 Q${337 + 9 * b} 267 267 233Z
    M413 172 C452 212 ${368 + 8 * a} 246 ${429 + 9 * a} 281 C${399 + 9 * a} 236 464 220 413 172Z`)
    cut(`M263 210 C310 226 ${346 + b * 8} 259 ${314 + 8 * b} 278 C${357 + b * 7} 259 313 219 263 210
    M408 194 Q${377 + a * 10} 226 ${411 + a * 9} 276 Q${385 + a * 9} 239 408 194`)
    c.restore()
  }
  function portrait(t, dark) {
    modelY = 5 + 2.4 * sin(t * 1.54)
    if (collect) base = c.getTransform().inverse()
    c.save()
    c.translate(modelX, modelY)
    c.scale(size, size)
    tail(t)
    ringlets(t)
    gown(t)
    dress()
    face(t, dark)
    c.restore()
  }
  function calf(t) {
    const s = sin(t * 2.4)
    c.save()
    c.translate(modelX + size * 580 + 7 * sin(t * 1.3), modelY + size * 185 + 8 * sin(t * 1.9))
    c.scale(-size, size)
    c.rotate(-0.21 + 0.09 * cos(t * 1.9))
    c.fillStyle = 'black'
    c.fill(new Path2D('M-49 6 C-12 21 -10 -35 35 -29 C84 -22 72 35 11 36 Q-33 36 -49 6'))
    c.save()
    c.translate(-42, 10)
    c.rotate(0.5 * s)
    c.fill(new Path2D('M7 7 Q-2 -6 -2 -10 Q-1 -35 -24 -38 Q-26 -20 -14 -13 Q-34 -24 -49 -17 Q-40 2 -17 -3 L2 9Z'))
    c.restore()
    c.fillStyle = 'white'
    c.fill(new Path2D('M-26 23 Q0 32 17 14 Q41 -4 63 3 C56 33 9 45 -26 23'))
    dot(38, -9, 3.5, 'white')
    c.save()
    c.translate(10, 15)
    c.rotate(0.27 * s)
    c.fillStyle = 'black'
    c.fill(new Path2D('M-2 -7 Q-8 14 -28 22 Q-2 30 9 2Z'))
    c.restore()
    c.restore()
    for (let i = 0; i < 5; i++) {
      const f = (t * 0.39 + i / 5) % 1
      c.globalAlpha = sin(PI * f)
      c.lineWidth = 1.65
      c.beginPath()
      c.arc(
        modelX + size * (550 + 15 * sin(i * 12 + t * 1.4) + f * 27),
        modelY + size * (146 - f * 110),
        (1 + 5 * f) * size,
        0,
        tau,
      )
      c.stroke()
    }
    c.globalAlpha = 1
  }
  const dust = Array.from({ length: 510 }, (_, i) => ({
    x: rand(),
    y: rand(),
    r: rand(),
    k: rand() * tau,
    star: i % 23 === 0,
  }))
  function air(t) {
    c.save()
    c.globalCompositeOperation = 'difference'
    for (const p of dust) {
      let x = ((p.x * 825 + t * (9 + p.r * 25)) % 825) - 12,
        y = 35 + p.y * 540 + sin(0.009 * x + t + p.k) * 33
      if (x < 32 || (x < 128 && y > 307) || (Math.abs(x - modelX - size * 340) < 113 * size && y < 260 * size)) continue
      const dx = x - cursor.x,
        dy = y - cursor.y,
        dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < 93) {
        const push = ((93 - dist) * 0.68) / (dist + 1)
        x += dx * push
        y += dy * push
      }
      c.globalAlpha = limit(Math.min(y / 55, (x - 22) / 56)) * (0.59 + 0.39 * sin(t * 1.6 + p.k))
      if (p.star) star(x, y, 4 + 6 * p.r, 'white')
      else {
        const n = 0.9 + p.r ** 3 * 3
        c.fillStyle = 'white'
        c.fillRect(x, y, n, n)
      }
    }
    c.restore()
    star(modelX + size * 507, modelY + size * 141, size * (13 + 4 * sin(t * 2)))
    star(modelX + size * 658, modelY + size * 213, size * (11 + 4 * cos(t * 1.8)))
    star(180, 158, 8 + 3 * cos(t * 1.4))
    star(232, 217, 5 + 3 * sin(t * 1.7))
    star(747, 325, 8 + 4 * sin(t * 1.3))
  }
  function spray(f, t) {
    const a = f ** 1.55
    c.fillStyle = '#000'
    for (const p of points) {
      const travel = a * (0.36 + p.v) * 155
      const dx = travel * (1 + cos(p.a + t * 1.5) * 0.91)
      const dy = travel * (sin(p.a + t) * 0.65 - 0.6) + sin(p.x * 0.016 + t * 2 + p.v) * a * 65
      const x = p.x + dx,
        y = p.y + dy
      if (x < 0 || y < 0 || y > 560 || x > 800) continue
      c.globalAlpha = (0.3 + 0.7 * p.r) * limit(f * 6) * (0.95 - 0.5 * a)
      c.fillRect(x, y, p.s, p.s)
    }
    c.globalAlpha = 1
  }

  const foam = document.createElement('canvas')
  foam.width = foam.height = 220
  const film = foam.getContext('2d')
  film.fillStyle = 'white'
  film.fillRect(0, 0, 220, 220)
  film.fillStyle = 'black'
  for (let j = 0; j < 55; j++) {
    for (let i = 0; i < 55; i++) {
      const x = i * 4 + 2 + (rand() - 0.5) * 2.5,
        y = j * 4 + 2 + (rand() - 0.5) * 2.5,
        r = 0.75 + rand() * 1.65
      film.beginPath()
      film.arc(x, y, r, 0, tau)
      film.fill()
    }
  }
  const texture = c.createPattern(foam, 'repeat')
  function stipple(t) {
    c.save()
    c.globalCompositeOperation = 'lighten'
    texture.setTransform(new DOMMatrix().translate(12 * t, 6 * sin(t * 0.9)))
    c.fillStyle = texture
    for (let i = -3; i < 84; i++) {
      c.globalAlpha = 0.13 + 0.84 * smooth((Math.abs(i * 10 - modelX - size * 340) - 8) / 229)
      c.fillRect(10 * i, 0, 10, 560)
    }
    c.globalAlpha = 1
    c.fillStyle = 'white'
    if (cursor.x > 0) {
      const field = c.createRadialGradient(cursor.x, cursor.y, 0, cursor.x, cursor.y, 82)
      field.addColorStop(0, 'white')
      field.addColorStop(1, 'transparent')
      c.fillStyle = field
      c.fillRect(cursor.x - 84, cursor.y - 84, 168, 168)
    }
    c.restore()
    c.fillStyle = 'black'
    for (let i = 0; i < points.length; i += 3) {
      const p = points[i],
        x = p.x + sin(t * 1.4 + p.a) * p.v * 6,
        y = p.y + sin(t * 1.3 + p.v + p.a) * p.r * 5
      const dx = x - cursor.x,
        dy = y - cursor.y,
        dist = Math.sqrt(dx * dx + dy * dy)
      const move = dist > 78 ? 0 : ((78 - dist) * 0.86) / (dist + 0.01)
      c.globalAlpha = 0.15 + 0.6 * p.v
      c.fillRect(x + dx * move, y + dy * move, p.s, p.s)
    }
    c.globalAlpha = 1
  }
  /** 右对齐近景，散射区域沿发梢向掌心收拢。 */
  function paint(t, age, dark) {
    const burst = smooth(age / 1.06) * smooth((2.9 - age) / 1.4)
    const { width, height } = c.canvas
    const scale = height / 560
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.fillStyle = '#fff'
    c.fillRect(0, 0, width, height)
    c.setTransform(scale, 0, 0, scale, width - 800 * scale, 0)
    c.save()
    if (burst > 0) {
      const edge = 906 - 1030 * burst
      c.beginPath()
      c.moveTo(-100, 0)
      for (let y = 0; y <= 560; y += 3)
        c.lineTo(edge + 40 * sin(y * 0.019 + t * 3) + 20 * sin(y * 0.062 + t * 6) + 25 * sin(y * 31.7), y)
      c.lineTo(-100, 560)
      c.closePath()
      c.clip()
    }
    if (burst < 1 || collect) {
      portrait(t, dark)
      stipple(t)
      collect = false
    }
    c.restore()
    if (burst > 0) spray(burst, t)
    calf(t)
    air(t)
  }
  return { paint, cursor }
}
