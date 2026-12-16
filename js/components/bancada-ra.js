import * as THREE from 'three';

// A origem local coincide com a sala. Peças e janelas compartilham a mesma transformação.
// O ponto do tampo agarrado pela pessoa permanece sob o raio mesmo ao virar a bancada.
export function criarBancada(espaco, objetos, mesa, cadeira) {
  const escala = .46, altura = cadeira.y - .35;
  const tampo = new THREE.Group();
  tampo.position.set(mesa.x, mesa.y, mesa.z);
  objetos.add(tampo);
  const w = mesa.w / 2, d = mesa.d / 2, r = .12;
  const forma = new THREE.Shape();
  forma.moveTo(-w + r, -d);
  forma.lineTo(w - r, -d); forma.quadraticCurveTo(w, -d, w, -d + r);
  forma.lineTo(w, d - r); forma.quadraticCurveTo(w, d, w - r, d);
  forma.lineTo(-w + r, d); forma.quadraticCurveTo(-w, d, -w, d - r);
  forma.lineTo(-w, -d + r); forma.quadraticCurveTo(-w, -d, -w + r, -d);
  const camada = (y, profundidade, color) => {
    const geo = new THREE.ExtrudeGeometry(forma, { depth: profundidade, bevelEnabled: false });
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: .85 }));
    m.rotation.x = -Math.PI / 2; m.position.y = y;
    tampo.add(m);
    return m;
  };
  camada(-.045, .044, '#283c47').receiveShadow = true;
  const borda = camada(-.062, .017, '#90a7af');
  const frente = new THREE.Vector3(mesa.x, altura - .039, mesa.z + d * escala + .018);
  function posicionar(ponto, destino, angulo) {
    espaco.rotation.y = angulo;
    espaco.position.copy(destino).sub(ponto.clone().applyQuaternion(espaco.quaternion));
    espaco.updateMatrixWorld(true);
  }
  return {
    frente,
    ativar(ativo) {
      tampo.visible = ativo;
      const k = ativo ? escala : 1;
      objetos.scale.setScalar(k);
      objetos.position.set(mesa.x * (1 - k), ativo ? altura - mesa.y * k : 0, mesa.z * (1 - k));
      espaco.rotation.set(0, 0, 0);
      espaco.position.set(0, 0, 0);
      espaco.updateMatrixWorld(true);
    },
    destacar(ativo) { borda.material.color.set(ativo ? '#ff715e' : '#90a7af'); },
    mover(ponto, destino, cabeca, compensacao) {
      const angulo = Math.atan2(cabeca.x - destino.x, cabeca.z - destino.z);
      posicionar(ponto, destino, angulo + compensacao);
    },
    centralizar(camera) {
      const dir = camera.getWorldDirection(new THREE.Vector3());
      posicionar(cadeira, camera.getWorldPosition(new THREE.Vector3()), Math.atan2(-dir.x, -dir.z));
    }
  };
}
