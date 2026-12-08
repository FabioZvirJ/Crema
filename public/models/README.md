# Modelos 3D Customizados (`.glb`) — Pipeline Opcional

A cena 3D da Crema Lab já utiliza iluminação **HDRI real** (`public/env/salon.hdr`), **texturas fotográficas PBR** (`public/textures/*.jpg`) e **geometria high-poly** integrada.

Se você quiser substituir qualquer peça por um modelo esculpido em Blender/Maya (formato `.glb` / glTF 2.0 binário), basta colocar o arquivo com o nome correspondente nesta pasta — ele será carregado automaticamente pelo `GLTFLoader`:

- `espresso-machine.glb` — substitui a máquina de espresso italiana do nicho direito.
