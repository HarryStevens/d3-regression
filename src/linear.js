import { determination } from "./utils/determination.js";
import { visitPoints } from "./utils/points.js";

export default function(){
  let x = d => d[0],
      y = d => d[1],
      domain;

  function linear(data){
    let n = 0,
        origin = 0, // first valid x
        scale = 0, // running scale of x relative to origin
        X = 0, // mean of normalized x
        Y = 0, // mean of y
        XY = 0, // centered sum of normalized x * y
        X2 = 0, // centered sum of normalized x squared
        xmin = domain ? +domain[0] : Infinity,
        xmax = domain ? +domain[1] : -Infinity;

    // Center and scale x before accumulating moments to avoid cancellation
    // at large offsets and an absolute variance threshold tied to x units.
    const normalize = dx => {
      const offset = dx - origin;
      return scale === 0 ? 0 : isFinite(offset) ? offset / scale : dx / scale - origin / scale;
    };

    visitPoints(data, x, y, (dx, dy) => {
      if (!n) origin = dx;
      const offset = dx - origin,
            extent = isFinite(offset) ? Math.abs(offset) : Math.max(Math.abs(dx), Math.abs(origin));
      if (extent > scale) {
        const ratio = scale / extent;
        X *= ratio;
        XY *= ratio;
        X2 *= ratio * ratio;
        scale = extent;
      }

      // Welford's online centered variance and covariance updates.
      const z = normalize(dx),
            deltaX = z - X,
            deltaY = dy - Y;
      ++n;
      X += deltaX / n;
      Y += deltaY / n;
      XY += deltaX * (dy - Y);
      X2 += deltaX * (z - X);
      
      if (!domain){
        if (dx < xmin) xmin = dx;
        if (dx > xmax) xmax = dx;
      }
    });

    const normalizedSlope = X2 === 0 ? 0 : XY / X2,
        slope = scale === 0 ? 0 : normalizedSlope / scale,
        fn = x => {
          if (normalizedSlope === 0) return slope * x + Y;
          const z = normalize(x) - X;
          if (isFinite(z)) return Y + normalizedSlope * z;
          // For distant extrapolation, normalized x may overflow even if y does not.
          const offset = x - origin;
          return Y - normalizedSlope * X
            + (isFinite(offset) ? slope * offset : slope * x - slope * origin);
        },
        intercept = fn(0),
        out = [[xmin, fn(xmin)], [xmax, fn(xmax)]];
    
    out.a = slope;
    out.b = intercept;
    out.predict = fn;
    out.rSquared = determination(data, x, y, Y, fn);

    return out;
  }

  linear.domain = function(arr){
    return arguments.length ? (domain = arr, linear) : domain;
  }

  linear.x = function(fn){
    return arguments.length ? (x = fn, linear) : x;
  }

  linear.y = function(fn){
    return arguments.length ? (y = fn, linear) : y;
  }

  return linear;
}
