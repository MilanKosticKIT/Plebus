- Smoother map, quieter computer (#76): the progress bars no longer redraw every frame, and a
  state message that changed nothing redraws nothing. Before, either made the renderer rebuild
  and re-upload the whole map (thousands of trees and peaks) up to 60 times a second. Buildings
  and the camera are their own render groups, the painted art has mipmaps for zooming out, and
  the map draws at most 60 frames a second.
