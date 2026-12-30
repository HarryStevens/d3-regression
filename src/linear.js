import { determination } from "./utils/determination.js";
import { visitPoints } from "./utils/points.js";

export default function(){
  let x = d => d[0],
      y = d => d[1],
      domain;

  function linear(data){
    let n = 0,
        origin = 0, // first valid x
        yOrigin = 0, // initial y offset
        scale = 0, // running scale of x relative to origin
        X = 0, // mean of normalized x
        Y = 0, // mean of y relative to yOrigin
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
      if (!n) {
        origin = dx;
        yOrigin = dy;
      }
      // Keep small changes in the running mean even at large y offsets.
      // Drop the shift if y crosses zero, where subtraction can overflow.
      if (yOrigin && Math.sign(dy) !== Math.sign(yOrigin)) {
        Y += yOrigin;
        yOrigin = 0;
      }
      dy -= yOrigin;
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
        meanY = yOrigin + Y,
        centered = x => {
          if (normalizedSlope === 0) return slope * x + meanY;
          const z = normalize(x) - X;
          if (isFinite(z)) return yOrigin + (Y + normalizedSlope * z);
          // For distant extrapolation, normalized x may overflow even if y does not.
          const offset = x - origin;
          return meanY - normalizedSlope * X
            + (isFinite(offset) ? slope * offset : slope * x - slope * origin);
        },
        intercept = centered(0),
        // Near zero, subtracting the mean can erase x entirely. Use the
        // intercept there unless the slope overflowed or is subnormal.
        fn = isFinite(intercept) && isFinite(slope) && Math.abs(slope) >= 2 ** -1022
          ? x => Math.abs(x) < scale ? intercept + slope * x : centered(x)
          : centered,
        out = [[xmin, fn(xmin)], [xmax, fn(xmax)]];
    
    out.a = slope;
    out.b = intercept;
    out.predict = fn;
    out.rSquared = determination(data, x, y, meanY, fn);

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
